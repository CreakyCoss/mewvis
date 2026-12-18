import type { KnowledgeMetadata } from "@mewvis/knowledge-sdk";
import { readProviderJson } from "../../provider-json.js";
import { checkSignal, fail, now, positive } from "../../util.js";
import type { KnowledgeAdapter } from "../../registry.js";
import { createKnowledgeSearchProvider } from "../search.js";

function fieldsOf(value: unknown, keys: readonly string[]): KnowledgeMetadata {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    fail("INVALID_ARGUMENT", "Invalid http-search options");
  return value as KnowledgeMetadata;
}
function required(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim())
    return fail("INVALID_ARGUMENT", "Missing http-search " + name);
  return value;
}

/** One read-only JSON search endpoint. Only explicitly mapped text fields leave the adapter. */
export const httpSearchAdapter: KnowledgeAdapter = {
  id: "http-search",
  allowBrowserConnections: true,
  name: "HTTP 检索",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["endpoint", "serviceId", "baseId", "baseName"],
    properties: {
      endpoint: { type: "string", format: "uri", title: "检索地址" },
      apiKey: {
        type: "string",
        writeOnly: true,
        title: "访问令牌",
        minLength: 1,
      },
      serviceId: { type: "string", title: "服务 ID", minLength: 1 },
      baseId: { type: "string", title: "知识库 ID", minLength: 1 },
      baseName: { type: "string", title: "知识库名称", minLength: 1 },
      maxResults: {
        type: "integer",
        minimum: 1,
        maximum: 100,
        default: 5,
        title: "最多返回条数",
      },
      timeoutMs: {
        type: "integer",
        minimum: 1,
        maximum: 2147483647,
        default: 10000,
        title: "超时（毫秒）",
      },
      fields: {
        type: "object",
        title: "字段映射",
        additionalProperties: false,
        properties: {
          query: { type: "string", title: "查询字段" },
          limit: { type: "string", title: "限制字段" },
          hits: { type: "string", title: "结果列表" },
          title: { type: "string", title: "标题字段" },
          text: { type: "string", title: "正文字段" },
        },
      },
    },
  },
  create({ endpoint, options, credential, fetch }) {
    const url = required(endpoint, "endpoint");
    fieldsOf(options, [
      "serviceId",
      "baseId",
      "baseName",
      "maxResults",
      "timeoutMs",
      "fields",
    ]);
    const fields = fieldsOf(
      options.fields === undefined ? {} : options.fields,
      ["query", "limit", "title", "text", "hits"],
    );
    const field = (name: string) =>
      fields[name] === undefined ? name : required(fields[name], "field name");
    const queryKey = field("query"),
      limitKey = field("limit");
    const titleKey = field("title"),
      textKey = field("text"),
      hitsKey = field("hits");
    if (queryKey === limitKey || titleKey === textKey)
      fail("INVALID_ARGUMENT", "Conflicting http-search field names");
    const timeoutMs = positive(options.timeoutMs, 10_000, 2_147_483_647);

    async function request(signal: AbortSignal, body?: string) {
      const token = await credential?.();
      if (token && !/^[!-~]+$/.test(token))
        fail("UNAUTHENTICATED", "Invalid search credential");
      checkSignal(signal);
      const deadline = AbortSignal.any([
        signal,
        AbortSignal.timeout(timeoutMs),
      ]);
      let response: Response;
      try {
        response = await fetch(url, {
          method: body ? "POST" : "HEAD",
          signal: deadline,
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
          headers: {
            accept: "application/json",
            ...(body ? { "content-type": "application/json" } : {}),
            ...(token ? { authorization: "Bearer " + token } : {}),
          },
          ...(body ? { body } : {}),
        });
      } catch {
        checkSignal(signal);
        return fail(
          deadline.aborted ? "TIMEOUT" : "UNAVAILABLE",
          "Search endpoint unavailable",
        );
      }
      if (!response.ok || !body) {
        await response.body?.cancel().catch(() => {});
        if (!body && [405, 501].includes(response.status)) return false;
        if (response.ok) return true;
        fail(
          response.status === 401
            ? "UNAUTHENTICATED"
            : response.status === 403
              ? "PERMISSION_DENIED"
              : response.status === 429
                ? "RATE_LIMITED"
                : [408, 504].includes(response.status)
                  ? "TIMEOUT"
                  : "UNAVAILABLE",
          "Search endpoint returned HTTP " + response.status,
        );
      }
      try {
        return await readProviderJson(response);
      } catch {
        checkSignal(signal);
        return fail(
          deadline.aborted ? "TIMEOUT" : "INVALID_RESPONSE",
          "Invalid search endpoint response",
        );
      }
    }

    return createKnowledgeSearchProvider({
      serviceId: required(options.serviceId, "serviceId"),
      base: {
        id: required(options.baseId, "baseId"),
        name: required(options.baseName, "baseName"),
      },
      maxResults: positive(options.maxResults, 5),
      async probe(signal) {
        const ok = await request(signal);
        return {
          status: ok ? "ready" : "degraded",
          checkedAt: now(),
          checks: [{ name: "search", status: ok ? "ok" : "warning" }],
        };
      },
      async search(query, limit, signal) {
        const data = await request(
          signal,
          JSON.stringify({ [queryKey]: query, [limitKey]: limit }),
        );
        const rows: unknown = Array.isArray(data)
          ? data
          : data && typeof data === "object"
            ? (data as Record<string, unknown>)[hitsKey]
            : undefined;
        if (!Array.isArray(rows))
          return fail("INVALID_RESPONSE", "Missing search results");
        return rows.slice(0, limit).map((row: unknown) => {
          if (!row || typeof row !== "object" || Array.isArray(row))
            return fail("INVALID_RESPONSE", "Invalid search result");
          const item = row as Record<string, unknown>;
          const title = item[titleKey],
            text = item[textKey];
          if (typeof title !== "string" || typeof text !== "string")
            return fail("INVALID_RESPONSE", "Invalid search result fields");
          return { title, text };
        });
      },
    });
  },
};
