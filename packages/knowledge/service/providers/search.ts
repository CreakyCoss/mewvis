import type {
  KnowledgeSearchHit,
  KnowledgeProbeResult,
} from "@mewvis/knowledge-sdk";
import type { KnowledgeProvider } from "@mewvis/knowledge-sdk";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";
import {
  createFileIngestion,
  type KnowledgeFileIngestion,
} from "./ingestion.js";
import { fail, positive } from "../util.js";

/** The upstream may only expose a text-query API. Its credentials and dataset id stay in the callback. */
export interface KnowledgeSearchSource {
  readonly serviceId: string;
  readonly base: {
    readonly id: string;
    readonly name: string;
    readonly description?: string;
  };
  readonly maxResults: number;
  /** Omit for query-only sources. No built-in parser or storage is used. */
  readonly ingestion?: KnowledgeFileIngestion;
  close?(): Promise<void>;
  probe(signal: AbortSignal): Promise<KnowledgeProbeResult>;
  search(
    query: string,
    limit: number,
    signal: AbortSignal,
  ): Promise<readonly Omit<KnowledgeSearchHit, "knowledgeBaseId" | "id">[]>;
}

export function createKnowledgeSearchProvider(
  source: KnowledgeSearchSource,
): KnowledgeProvider {
  const maxResults = positive(source.maxResults, 5);
  const base = {
    id: source.base.id,
    name: source.base.name,
    ...(source.base.description
      ? { description: source.base.description }
      : {}),
    state: "ready" as const,
  };
  const ingestion =
    source.ingestion && createFileIngestion(base.id, source.ingestion);
  return defineKnowledgeProvider({
    serviceId: source.serviceId,
    capabilities: {
      ...ingestion?.capabilities,
      limits: {
        maxPageSize: 10,
        maxSearchResults: maxResults,
        ...ingestion?.capabilities.limits,
      },
    },
    ...(ingestion ? { bytes: ingestion.bytes } : {}),
    async close() {
      ingestion?.close();
      await source.close?.();
    },
    handlers: {
      "service.probe": (_, { signal }) => source.probe(signal),
      "bases.list"(params, { capabilities }) {
        if (params.cursor || (params.limit ?? 1) > 10)
          fail("INVALID_ARGUMENT", "Invalid page");
        return { items: [{ ...base, capabilities }], nextCursor: null };
      },
      async search(params, { signal }) {
        if (params.knowledgeBaseIds.some((id) => id !== base.id))
          fail("NOT_FOUND", "Unknown base");
        const limit = params.limit ?? maxResults;
        const start = performance.now();
        const results = await source.search(params.query, limit, signal);
        const hits = results.slice(0, limit).map((hit, index) => ({
          ...hit,
          id: "hit-" + index,
          knowledgeBaseId: base.id,
        }));
        return {
          hits,
          diagnostics: {
            status: "complete",
            elapsedMs: performance.now() - start,
            targets: [{ knowledgeBaseId: base.id, status: "ok" }],
            warnings: [],
          },
        };
      },
      ...ingestion?.handlers,
    },
  });
}
