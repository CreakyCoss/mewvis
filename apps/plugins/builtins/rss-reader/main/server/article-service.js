import { createHash, randomUUID } from "node:crypto";
import { parseFeedsYaml } from "dsh-rss";
import { decodeHTML } from "entities";
import { parse, stringify } from "yaml";
import { cachePrefix, loadCache, httpUrl, normalizeFeeds } from "../cache.js";

const digest = (...values) =>
  createHash("sha256")
    .update(JSON.stringify(values))
    .digest("base64url")
    .slice(0, 24);
const plain = (value) =>
  decodeHTML(value)
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<[^<>]*>/g, " ")
    .replace(
      /[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,
      " ",
    )
    .replace(
      /(?:https?:)?\/\/[^\s<>]+|rss:(?:cache-part|feed|marks|preferences):[^\s]+/gi,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();

const subscriptions = (yaml) => {
  const raw = parse(yaml) ?? [];
  const feeds = parseFeedsYaml(yaml);
  const versions = new Map();
  for (const [index, feed] of feeds.entries()) {
    const url = httpUrl(feed.url);
    const { subscription, since } = raw[index] ?? {};
    if (typeof subscription === "string" && Number.isSafeInteger(since))
      versions.set(url, { subscription, since });
  }
  return normalizeFeeds(feeds).map((feed) => {
    const version = versions.get(feed.url);
    const sourceRef = "src_" + digest(feed.url, version?.subscription);
    const label =
      feed.name === new URL(feed.url).hostname ? "" : plain(feed.name);
    return {
      ...feed,
      version,
      sourceRef,
      source: label.slice(0, 160) || "未命名订阅",
    };
  });
};

// dsh-rss ignores extra YAML fields. Keep the incarnation in the same settings
// transaction as the subscription, so a removed URL never revives an old grant.
export const versionedSubscriptions = (scope) => ({
  get: () => scope.get(),
  update({ feedsYaml }) {
    const previous = new Map(
      subscriptions(scope.get().feedsYaml).map((feed) => [
        feed.url,
        feed.version,
      ]),
    );
    const next = parseFeedsYaml(feedsYaml).map((feed) => {
      const url = httpUrl(feed.url);
      const version = previous.has(url)
        ? previous.get(url)
        : { subscription: randomUUID(), since: Date.now() };
      return { ...feed, ...version };
    });
    return scope.update({ feedsYaml: stringify(next) });
  },
});

const timestamp = (value) => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date.toISOString() : null;
};

async function snapshot(storage, feed, signal) {
  const key = cachePrefix + encodeURIComponent(feed.url);
  const unsynced = { articles: [], state: "notSynced", syncedAt: null };
  let index = await storage.getItem(key);
  for (let attempt = 0; ; attempt++) {
    try {
      const cache = await loadCache(storage, index, signal);
      if (!cache) {
        if (index !== null) throw new Error("Invalid cache");
        return unsynced;
      }
      const syncedAt = timestamp(cache.updated);
      if (
        !syncedAt ||
        httpUrl(cache.feed.url) !== feed.url ||
        cache.articles.some((article) => article.feedUrl !== feed.url)
      )
        throw new Error("Invalid cache");
      const since = feed.version?.since ?? 0;
      if (cache.updated < since) return unsynced;
      const articles = cache.articles
        .filter((article) => (article.lastSeen ?? article.received) >= since)
        .map((article) => ({
          raw: article,
          item: {
            source: feed.source,
            sourceRef: feed.sourceRef,
            articleRef:
              "art_" +
              feed.sourceRef.slice(4) +
              "." +
              digest(feed.sourceRef, article.id),
            title: plain(article.title).slice(0, 512) || "无标题文章",
            publishedAt: timestamp(article.published),
          },
        }));
      return {
        articles,
        syncedAt,
        state: Date.now() - cache.updated > 900_000 ? "stale" : "fresh",
      };
    } catch (error) {
      signal.throwIfAborted();
      // A writer may retire the previous chunks just after we read its index.
      if (attempt || index?.version !== 2) throw error;
      const current = await storage.getItem(key);
      if (JSON.stringify(index) === JSON.stringify(current)) throw error;
      index = current;
    }
  }
}

const search = ({ keyword, from, to, cursor, limit = 10 }, entries) => {
  const query = keyword?.trim().toLowerCase();
  const items = entries
    .map(({ item }) => item)
    .filter(
      ({ title, publishedAt }) =>
        (!query || title.toLowerCase().includes(query)) &&
        (!from ||
          (publishedAt && Date.parse(publishedAt) >= Date.parse(from))) &&
        (!to || (publishedAt && Date.parse(publishedAt) <= Date.parse(to))),
    )
    .sort(
      (a, b) =>
        (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") ||
        a.articleRef.localeCompare(b.articleRef, "en"),
    );
  const start = cursor
    ? items.findIndex((item) => item.articleRef === cursor) + 1
    : 0;
  if (cursor && !start) throw new Error("Cursor expired");
  const page = items.slice(start, start + limit);
  return {
    items: page,
    nextCursor: start + limit < items.length ? page.at(-1).articleRef : null,
  };
};

const read = (articleRef, entries) => {
  const entry = entries.find(({ item }) => item.articleRef === articleRef);
  if (!entry) throw new Error("Article unavailable");
  const { raw, item } = entry;
  const content = plain(raw.content);
  const value = content || plain(raw.summary);
  const bytes = Buffer.from(value);
  const truncated = bytes.length > 16384;
  // Streaming decoding holds back an incomplete final code point.
  const text = truncated
    ? new TextDecoder().decode(bytes.subarray(0, 16384), { stream: true })
    : value;
  return {
    ...item,
    text,
    completeness: content ? "content" : value ? "summary" : "empty",
    truncated,
  };
};

export const articleServices = (storage, scope) => {
  let previous;
  let current;
  const feeds = () => {
    const yaml = scope.get().feedsYaml;
    if (!current || yaml !== previous) {
      current = subscriptions(yaml);
      previous = yaml;
    }
    return current;
  };
  const lookup = (ref) => feeds().find((feed) => feed.sourceRef === ref);
  const articles = (method) => ({
    method: { service: "rss.articles", major: 1, method },
    async read(input, { resource, signal }) {
      const sourceOf = (ref) => "src_" + ref.slice(4, 28);
      if (method === "read" && resource === input.articleRef)
        resource = sourceOf(input.articleRef);
      if (method === "search") {
        if (
          input.sourceRef === undefined &&
          resource === "rss_articles_search"
        ) {
          const matches = feeds().filter(
            (item) => item.source === input.source?.trim(),
          );
          if (matches.length !== 1) throw new Error("Ambiguous subscription");
          resource = matches[0].sourceRef;
        } else if (input.sourceRef !== resource) throw new Error("Unavailable");
        if (input.cursor && sourceOf(input.cursor) !== resource)
          throw new Error("Invalid cursor");
        if (
          input.from &&
          input.to &&
          Date.parse(input.from) > Date.parse(input.to)
        )
          throw new Error("Invalid time range");
      }
      const feed = lookup(resource);
      if (!feed || (input.source && feed.source !== input.source.trim()))
        throw new Error("Unavailable");
      const { articles, state, syncedAt } = await snapshot(
        storage,
        feed,
        signal,
      ).catch(() => ({
        articles: [],
        state: "failed",
        syncedAt: null,
      }));
      signal.throwIfAborted();
      if (!lookup(resource)) throw new Error("Removed");
      if (method === "read")
        return { ...read(input.articleRef, articles), state, syncedAt };
      return {
        sourceRef: resource,
        source: feed.source,
        state,
        syncedAt,
        ...search(input, articles),
      };
    },
  });
  return [
    {
      method: { service: "rss.subscriptions", major: 1, method: "list" },
      async read() {
        return feeds().map(({ sourceRef, source }) => ({ sourceRef, source }));
      },
    },
    articles("search"),
    articles("read"),
  ];
};
