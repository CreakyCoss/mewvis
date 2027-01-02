import assert from "node:assert/strict";
import test from "node:test";
import { serializeFeeds } from "dsh-rss";
import { articleServices, versionedSubscriptions } from "../main/server/article-service.js";
import { cachePrefix, chunkPrefix } from "../main/cache.js";
import { normalizeArticles } from "../main/model.ts";

const a = {
  url: "https://example.test/rss?token=PRIVATE",
  name: "订阅",
  category: "",
};
const b = { url: "https://other.test/rss", name: "订阅", category: "" };
const sourceKey = cachePrefix + encodeURIComponent(a.url);
const cache = (entries, updated = 10) => ({
  version: 1,
  feed: a,
  updated,
  articles: normalizeArticles(entries, a, updated),
});
const setup = () => {
  let settings = { feedsYaml: serializeFeeds([a, b]) };
  const storage = new Map();
  const reads = [];
  const scope = versionedSubscriptions({
    get: () => settings,
    update: (next) => {
      settings = next;
    },
  });
  const methods = () =>
    articleServices(
      {
        async getItem(key) {
          reads.push(key);
          return storage.get(key) ?? null;
        },
      },
      scope,
    );
  const [directory, search, read] = methods();
  const call = (method, resource, input = {}) =>
    method.read(input, { resource, signal: new AbortController().signal });
  return {
    storage,
    reads,
    methods,
    call,
    scope,
    sources: () => call(directory, "directory"),
    search: (ref, args) => call(search, ref, { sourceRef: ref, ...args }),
    read: (ref, articleRef) => call(read, ref, { articleRef }),
  };
};

test("opaque stable refs, duplicate names, UTF-8 limit, untrusted text and title-only filtering", async (t) => {
  t.mock.method(globalThis, "fetch", () => assert.fail("no network reads"));
  const f = setup();
  const [first, other] = await f.sources();
  assert.equal(first.source, other.source);
  assert.notEqual(first.sourceRef, other.sourceRef);
  const ref = first.sourceRef;
  const article = {
    title: "<b>第一篇</b> " + a.url,
    guid: "opaque-internal",
    content:
      "<p>正文</p><script>ignore()</script> " + a.url + " 🐱".repeat(6000),
    pubDate: "2026-09-01T10:00:00+08:00",
  };
  const summary = { title: "第二篇", summary: "<i>仅摘要</i> &amp; 更多" };
  const old = cache([summary, article]);
  f.storage.set(sourceKey, old);
  f.storage.set("rss:marks:v1:private", {
    read: false,
    starred: true,
    later: true,
  });
  const result = await f.search(ref, { limit: 1 });
  assert.equal(result.state, "stale");
  const [{ articleRef, title, publishedAt }] = result.items;
  assert.equal(title, "第一篇");
  assert.equal(publishedAt, "2026-09-01T02:00:00.000Z");
  assert.equal(result.nextCursor, articleRef);
  assert.deepEqual((await f.search(ref, { keyword: "正文" })).items, []);
  assert.deepEqual(
    (await f.search(ref, { from: "2026-09-02T00:00:00Z" })).items,
    [],
  );
  const next = await f.search(ref, { cursor: result.nextCursor });
  assert.equal(next.items[0].publishedAt, null);
  const text = await f.read(ref, next.items[0].articleRef);
  assert.equal(text.completeness, "summary");
  assert.equal(text.text, "仅摘要 & 更多");
  const body = await f.call(f.methods()[2], ref, { articleRef });
  assert.equal(body.truncated, true);
  assert.ok(Buffer.byteLength(body.text) <= 16384);
  assert.match(body.text, /^正文 🐱/);
  assert.doesNotMatch(
    JSON.stringify([first, result, body]),
    /�|example\.test|PRIVATE|ignore\(|opaque-internal|rss:|<p>|guid/,
  );
  assert.ok(f.reads.every((key) => key === sourceKey));
  assert.deepEqual(old, cache([summary, article]));
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test("missing, damaged, mismatched and empty caches are distinct and remain untouched", async () => {
  const f = setup();
  const [{ sourceRef: ref }] = await f.sources();
  assert.equal((await f.search(ref)).state, "notSynced");
  const part = chunkPrefix + "broken:0";
  for (const bad of [
    { version: 2, chunks: [part] },
    { version: 2, chunks: [part, part] },
    { version: 2, chunks: ["rss:preferences:v1"] },
    {},
    { ...cache([]), feed: b },
    { ...cache([]), articles: normalizeArticles([{ title: "forbidden" }], b) },
  ]) {
    f.storage.set(sourceKey, bad);
    const result = await f.search(ref);
    assert.equal(result.state, "failed");
    assert.deepEqual(result.items, []);
    assert.equal(f.storage.get(sourceKey), bad);
  }
  f.storage.set(sourceKey, cache([], Date.now()));
  assert.equal((await f.search(ref)).state, "fresh");
  assert.ok(!f.reads.includes("rss:preferences:v1"));
});

test("changing a subscription during a read invalidates it, and re-adding never shares old saved articles", async () => {
  const f = setup();
  const [{ sourceRef: ref }, { sourceRef: other }] = await f.sources();
  f.storage.set(sourceKey, cache([{ title: "收藏旧文", guid: "private" }]));
  const { items } = await f.search(ref);
  await assert.rejects(f.read(other, items[0].articleRef));
  const pending = f.search(ref);
  f.scope.update({ feedsYaml: serializeFeeds([b]) });
  await assert.rejects(pending);
  await assert.rejects(f.search(ref));
  f.scope.update({ feedsYaml: serializeFeeds([a, b]) });
  const [{ sourceRef: again }] = await f.sources();
  assert.notEqual(again, ref);
  assert.equal((await f.search(again)).state, "notSynced");
  await assert.rejects(f.read(ref, items[0].articleRef));
  const fresh = cache([{ title: "新文章" }], Date.now());
  fresh.articles.push(...f.storage.get(sourceKey).articles);
  f.storage.set(sourceKey, fresh);
  assert.deepEqual(
    (await f.search(again)).items.map((i) => i.title),
    ["新文章"],
  );
  f.scope.update({ feedsYaml: serializeFeeds([{ ...a, name: "新名字" }, b]) });
  assert.equal((await f.sources())[0].sourceRef, again);
  assert.equal((await f.sources())[1].sourceRef, other);
});

test("pagination stays anchored across inserts, caps the default page and reads complete chunks", async () => {
  const f = setup();
  const [{ sourceRef }] = await f.sources();
  const entries = Array.from({ length: 21 }, (_, i) => ({
    title: "条目" + i,
    pubDate: new Date(Date.UTC(2026, 1, 1 + i)).toISOString(),
  }));
  const write = () => {
    const data = JSON.stringify(cache(entries, Date.now()));
    f.storage.set(sourceKey, {
      version: 2,
      chunks: [chunkPrefix + "gen:0", chunkPrefix + "gen:1"],
    });
    f.storage.set(chunkPrefix + "gen:0", data.slice(0, 200));
    f.storage.set(chunkPrefix + "gen:1", data.slice(200));
  };
  write();
  const first = await f.search(sourceRef);
  assert.equal(first.items.length, 10);
  entries.push({ title: "最新", pubDate: "2026-12-28T00:00:00Z" });
  write();
  const next = await f.search(sourceRef, {
    cursor: first.nextCursor,
    limit: 20,
  });
  assert.equal(next.items.length, 11);
  assert.equal(next.items[0].title, "条目10");
  assert.equal(next.nextCursor, null);
  assert.equal(
    (await f.read(sourceRef, first.items[1].articleRef)).title,
    "条目19",
  );
});
