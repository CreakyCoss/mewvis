import { KnowledgeError, type KnowledgeMetadata } from "@mewvis/knowledge-sdk";
import type { KnowledgeAdapter } from "../../registry.js";
import { createKnowledgeSearchProvider } from "../search.js";
import type { KnowledgeIngestionJob } from "../ingestion.js";
import { readProviderJson } from "../../provider-json.js";
import { checkSignal, fail, hash, now } from "../../util.js";

function record(value: unknown): KnowledgeMetadata {
  if (!value || typeof value !== "object" || Array.isArray(value))
    fail("INVALID_RESPONSE", "Invalid knowledge record");
  return value as KnowledgeMetadata;
}

function identifier(value: unknown) {
  if (
    typeof value !== "string" ||
    !value.trim() ||
    value === "." ||
    value === ".."
  )
    fail("INVALID_RESPONSE", "Invalid knowledge identifier");
  return value;
}

/** One explicitly selected data space per connection. Never query all libraries on an empty selection. */
export const weknoraAdapter: KnowledgeAdapter = {
  id: "weknora",
  allowBrowserConnections: true,
  name: "WeKnora",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["endpoint", "apiKey", "baseId"],
    properties: {
      endpoint: {
        type: "string",
        format: "uri",
        title: "服务地址（含 /api/v1）",
      },
      apiKey: {
        type: "string",
        minLength: 1,
        title: "API Key",
        writeOnly: true,
      },
      baseId: { type: "string", minLength: 1, title: "知识库 ID" },
      allowImport: {
        type: "boolean",
        default: false,
        title: "允许文件导入（需要写入权限）",
      },
    },
  },
  async create({ endpoint, credential, options, fetch }) {
    if (
      !endpoint ||
      !credential ||
      typeof options.baseId !== "string" ||
      !options.baseId.trim() ||
      [".", ".."].includes(options.baseId) ||
      Object.keys(options).some(
        (key) => !["baseId", "allowImport"].includes(key),
      ) ||
      (options.allowImport !== undefined &&
        typeof options.allowImport !== "boolean")
    )
      fail(
        "INVALID_ARGUMENT",
        "Expected WeKnora endpoint, credential and baseId",
      );
    const baseId = options.baseId;
    const root = endpoint.replace(/\/+$/, "");
    const basePath = "/knowledge-bases/" + encodeURIComponent(baseId);
    async function request(
      path: string,
      signal: AbortSignal,
      body?: string | FormData,
      skipDuplicate = false,
    ) {
      const key = await credential!();
      if (!/^[!-~]{1,4096}$/.test(key))
        fail("UNAUTHENTICATED", "Missing provider credential");
      const deadline = AbortSignal.any([signal, AbortSignal.timeout(60_000)]);
      try {
        const response = await fetch(root + path, {
          headers: {
            "X-API-Key": key,
            accept: "application/json",
            ...(typeof body === "string"
              ? { "content-type": "application/json" }
              : {}),
          },
          ...(body ? { method: "POST", body } : {}),
          signal: deadline,
          credentials: "omit",
          redirect: "error",
          cache: "no-store",
        });
        const duplicate = response.status === 409 && skipDuplicate;
        if (!response.ok && !duplicate) {
          await response.body?.cancel();
          const status = response.status;
          fail(
            status === 401
              ? "UNAUTHENTICATED"
              : status === 403
                ? "PERMISSION_DENIED"
                : status === 404
                  ? "NOT_FOUND"
                  : status === 409
                    ? "CONFLICT"
                    : status === 429
                      ? "RATE_LIMITED"
                      : "UNAVAILABLE",
            "Knowledge service returned HTTP " + status,
          );
        }
        const envelope = record(await readProviderJson(response));
        if (!duplicate && envelope.success !== true)
          fail("INVALID_RESPONSE", "Invalid knowledge response");
        return { data: envelope.data, duplicate };
      } catch (error) {
        checkSignal(signal);
        if (deadline.aborted) fail("TIMEOUT", "Knowledge request timed out");
        if (error instanceof KnowledgeError) throw error;
        return fail("TRANSPORT_ERROR", "Knowledge request failed");
      }
    }
    const info = async (signal: AbortSignal) => {
      const base = record((await request(basePath, signal)).data);
      if (
        base.id !== baseId ||
        typeof base.name !== "string" ||
        !base.name.trim()
      )
        fail("INVALID_RESPONSE", "Unexpected knowledge base");
      return { id: baseId, name: base.name };
    };
    function receipt(value: unknown, skipped = false): KnowledgeIngestionJob {
      const item = record(value);
      if (item.knowledge_base_id !== baseId)
        fail("INVALID_RESPONSE", "Unexpected document scope");
      const id = identifier(item.id);
      const status = item.parse_status;
      const state =
        skipped || status === "completed"
          ? "succeeded"
          : status === "failed"
            ? "failed"
            : status === "pending"
              ? "queued"
              : status === "processing" || status === "finalizing"
                ? "running"
                : fail(
                    "INVALID_RESPONSE",
                    "Unknown document processing status",
                  );
      const timestamp = (v: unknown) =>
        typeof v === "string" && Number.isFinite(Date.parse(v))
          ? new Date(v).toISOString()
          : now();
      return {
        id,
        state,
        createdAt: timestamp(item.created_at),
        updatedAt: timestamp(item.updated_at),
        progress: {
          total: 1,
          processed: state === "succeeded" || state === "failed" ? 1 : 0,
          failed: state === "failed" ? 1 : 0,
          skipped: skipped ? 1 : 0,
        },
        ...(state === "failed"
          ? { error: { code: "INTERNAL_ERROR", message: "文件处理失败。" } }
          : {}),
      };
    }
    return createKnowledgeSearchProvider({
      serviceId: hash(["weknora", root, baseId]),
      base: await info(AbortSignal.timeout(10000)),
      maxResults: 20,
      async probe(signal) {
        await info(signal);
        return {
          status: "ready",
          checks: [{ name: "catalog", status: "ok" }],
          checkedAt: now(),
        };
      },
      async search(query, limit, signal) {
        const { data } = await request(
          "/knowledge-search",
          signal,
          JSON.stringify({ query, knowledge_base_ids: [baseId] }),
        );
        if (!Array.isArray(data))
          fail("INVALID_RESPONSE", "Missing search hits");
        return data.slice(0, limit).map((row) => {
          const hit = record(row);
          if (
            (hit.knowledge_base_id !== undefined &&
              hit.knowledge_base_id !== baseId) ||
            typeof hit.content !== "string"
          )
            fail("INVALID_RESPONSE", "Invalid search hit");
          const title = hit.knowledge_title || hit.knowledge_filename;
          return {
            title: typeof title === "string" && title.trim() ? title : "文档",
            text: hit.content,
            ...(hit.knowledge_id
              ? { documentId: identifier(hit.knowledge_id) }
              : {}),
            ...(hit.id ? { chunkId: identifier(hit.id) } : {}),
          };
        });
      },
      ...(options.allowImport
        ? {
            ingestion: {
              maxImportDocuments: 1,
              async importFiles(
                { files, duplicatePolicy, replaceDocumentId },
                signal,
              ) {
                if (replaceDocumentId || duplicatePolicy === "replace")
                  fail("NOT_SUPPORTED", "此服务不支持原位替换。");
                const file = files[0]!;
                const form = new FormData();
                form.set("file", file.body, file.fileName);
                const result = await request(
                  basePath + "/knowledge/file",
                  signal,
                  form,
                  duplicatePolicy === "skip",
                );
                return receipt(result.data, result.duplicate);
              },
              async getJob(id, signal) {
                const result = await request(
                  "/knowledge/" + encodeURIComponent(identifier(id)),
                  signal,
                );
                return receipt(result.data);
              },
            },
          }
        : {}),
    });
  },
};
