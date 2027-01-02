export const cachePrefix = "rss:feed:v1:",
  chunkPrefix = "rss:cache-part:v1:";
export const record = (x) =>
  x !== null && typeof x === "object" && !Array.isArray(x) ? x : {};
export const string = (x) => (typeof x === "string" ? x : "");
export function httpUrl(value, base) {
  // An absent article link must fall through to the title/date identity.
  if (!string(value).trim()) return "";
  try {
    const url = new URL(string(value), base);
    return /^https?:$/.test(url.protocol) && !url.username && !url.password
      ? url.href
      : "";
  } catch {
    return "";
  }
}
export function normalizeFeeds(input) {
  if (!Array.isArray(input)) throw new Error("订阅列表格式不正确，请重试。");
  const unique = new Map();
  for (const raw of input) {
    const item = record(raw),
      url = httpUrl(item.url);
    if (url)
      unique.set(url, {
        url,
        name: string(item.name).trim() || new URL(url).hostname,
        category: string(item.category).trim(),
      });
  }
  return [...unique.values()];
}
export function readCache(value) {
  if (value === null) return null;
  const item = record(value);
  if (
    item.version !== 1 ||
    !Array.isArray(item.articles) ||
    typeof item.updated !== "number"
  )
    throw new Error("阅读缓存格式不正确，未覆盖原数据。");
  const feed = normalizeFeeds([item.feed])[0];
  if (!feed) throw new Error("订阅缓存缺少有效来源。");
  for (const article of item.articles) {
    const a = record(article);
    if (
      ![
        "id",
        "feedUrl",
        "source",
        "title",
        "link",
        "author",
        "published",
        "summary",
        "content",
        "contentHtml",
      ].every((k) => typeof a[k] === "string") ||
      (a.lastSeen !== undefined && typeof a.lastSeen !== "number") ||
      typeof a.received !== "number"
    )
      throw new Error("文章缓存格式不正确，未覆盖原数据。");
  }
  return item;
}
export const chunkKeys = (value) => {
  const item = record(value);
  if (item.version !== 2) return null;
  if (
    !Array.isArray(item.chunks) ||
    !item.chunks.length ||
    new Set(item.chunks).size !== item.chunks.length ||
    !item.chunks.every(
      (key) => typeof key === "string" && key.startsWith(chunkPrefix),
    )
  )
    throw new Error("阅读缓存索引不正确，未覆盖原数据。");
  return item.chunks;
};
export const loadCache = async (storage, value, signal) => {
  const keys = chunkKeys(value);
  if (!keys) return readCache(value);
  const parts = [];
  for (const key of keys) {
    signal?.throwIfAborted();
    const part = await storage.getItem(key);
    if (typeof part !== "string")
      throw new Error("阅读缓存不完整，未覆盖原数据。");
    parts.push(part);
  }
  return readCache(JSON.parse(parts.join("")));
};
