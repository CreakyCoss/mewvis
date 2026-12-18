import type { KnowledgeMetadata } from "@mewvis/knowledge-sdk";
import { readProviderJson } from "../../provider-json.js";
import { checkSignal, fail, now, positive } from "../../util.js";
import type { ProviderContext } from "../../index.js";
import { createKnowledgeSearchProvider } from "../search.js";

function required(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim())
    return fail("INVALID_ARGUMENT", "Missing http-search " + name);
  return value;
}

/** One read-only JSON search endpoint. Only explicitly mapped text fields leave the adapter. */
export function open(
  { endpoint, ...options }: KnowledgeMetadata,
  { credential, fetch }: ProviderContext,
) {
  const url = required(endpoint, "endpoint");
  const fields = (options.fields ?? {}) as KnowledgeMetadata;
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
    const deadline = AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)]);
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
}
