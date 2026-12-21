import { createTransportClient } from "@mewvis/knowledge-sdk/protocol";
import { view, authorize, type AccessView } from "../../../access.js";
import { randomUUID } from "node:crypto";
import {
  KNOWLEDGE_PROTOCOL_VERSION,
  KNOWLEDGE_METHODS,
  isKnowledgeMutation,
  parseKnowledgeRequest,
  parseKnowledgeResponse,
  validateKnowledgeResult,
  type KnowledgeCapabilities,
  type KnowledgeClient,
  type KnowledgeDocumentSummary,
  type KnowledgeJob,
  type KnowledgeMethod,
  type KnowledgeOutput,
  type KnowledgeProbeResult,
  type KnowledgeRequest,
  type KnowledgeResponse,
  type KnowledgeTransport,
} from "@mewvis/knowledge-sdk";
import type { SqliteKnowledgeServiceConfiguration } from "./index.js";
import type { KnowledgeAccess, KnowledgeService } from "../../../index.js";
import type { BuiltinRuntimeOptions } from "../options.js";
import type { ServiceLimits } from "./types.js";
import { SqliteKnowledgeStore, type BaseRow } from "./store.js";
import {
  createEmbeddingProvider,
  abortable,
  normalized,
} from "../embeddings.js";
import { KnowledgeJobs } from "./jobs.js";
import { KnowledgeRetriever } from "./search.js";
import { createAttachmentStorage } from "../attachments/factory.js";
import { SqliteAttachments } from "./attachments.js";
import {
  canonical,
  checkSignal,
  fail,
  hash,
  json,
  now,
  positive,
  safeError,
} from "../../../util.js";

const filterOperators = [
  "eq",
  "ne",
  "gt",
  "gte",
  "lt",
  "lte",
  "in",
  "notIn",
  "exists",
  "and",
  "or",
  "not",
] as const;
const supportedMethods = [
  "service.describe",
  "service.probe",
  "bases.list",
  "bases.get",
  "bases.create",
  "bases.update",
  "bases.delete",
  "bases.reindex",
  "documents.list",
  "documents.get",
  "documents.import",
  "documents.delete",
  "documents.reindex",
  "chunks.list",
  "chunks.get",
  "search",
  "jobs.list",
  "jobs.get",
  "jobs.cancel",
] as const satisfies readonly KnowledgeMethod[];

/** Creates a trusted, in-process service. It never reads host configuration or registers network/UI endpoints. */
export async function createSqliteService(
  configuration: SqliteKnowledgeServiceConfiguration,
  options: BuiltinRuntimeOptions,
): Promise<KnowledgeService> {
  const config = configuration;
  const embedding = createEmbeddingProvider(config.embedding, options);
  const maxCharacters = positive(config.chunkSize, 1200, 16_384);
  const overlapCharacters =
    config.chunkOverlap ?? Math.min(160, Math.floor(maxCharacters / 5));
  if (
    !Number.isSafeInteger(overlapCharacters) ||
    overlapCharacters < 0 ||
    overlapCharacters >= maxCharacters
  )
    fail("INVALID_ARGUMENT", "Chunk overlap must be smaller than chunk size");
  const limits: ServiceLimits = {
    maxImportDocuments: positive(config.limits?.maxImportDocuments, 100, 1000),
    maxDocumentCharacters: positive(
      config.limits?.maxDocumentCharacters,
      2_000_000,
      16_000_000,
    ),
    maxChunksPerBase: positive(config.limits?.maxChunksPerBase, 100_000),
    maxVectorSearchChunks: positive(
      config.limits?.maxVectorSearchChunks,
      20_000,
    ),
    maxVectorSearchBytes: positive(
      config.limits?.maxVectorSearchBytes,
      128 * 1024 * 1024,
    ),
  };
  const maxAttachmentBytes = positive(
    config.attachments?.maxBytes,
    32 * 1024 * 1024,
    128 * 1024 * 1024,
  );
  const uploadExpiry = positive(
    config.attachments?.uploadExpiryMs,
    60 * 60_000,
  );
  const retention = positive(
    config.attachments?.unreferencedRetentionMs,
    24 * 60 * 60_000,
  );
  const parser = options.fileParser;
  if (
    parser &&
    (!Array.isArray(parser.extensions) ||
      !parser.extensions.length ||
      !parser.extensions.every(
        (ext) =>
          typeof ext === "string" && /^\.[a-z0-9][a-z0-9._+-]*$/i.test(ext),
      ) ||
      new Set(parser.extensions).size !== parser.extensions.length ||
      !Number.isSafeInteger(parser.maxBatchBytes) ||
      parser.maxBatchBytes <= 0 ||
      (parser.previewWarnings !== undefined &&
        typeof parser.previewWarnings !== "function") ||
      typeof parser.parse !== "function")
  )
    fail("INVALID_ARGUMENT", "Invalid file parser configuration");
  const supportsFile = (name: string) =>
    parser?.extensions.some((ext) =>
      name.toLowerCase().endsWith(ext.toLowerCase()),
    );
  const storage = config.attachmentStorage
    ? await createAttachmentStorage(config.attachmentStorage)
    : undefined;
  let store: SqliteKnowledgeStore;
  try {
    store = new SqliteKnowledgeStore(config.storage.directory);
  } catch (error) {
    await storage?.close();
    throw error;
  }
  try {
    store.bindAttachmentStorage(
      storage
        ? hash({
            storageId: storage.storageId,
            directory: storage.directory,
            kind: "local",
          })
        : undefined,
    );
  } catch (error) {
    store.close();
    await storage?.close();
    throw error;
  }
  const attachments = storage
    ? new SqliteAttachments(
        store,
        storage,
        maxAttachmentBytes,
        uploadExpiry,
        retention,
      )
    : undefined;
  const parseFile =
    attachments && parser
      ? async (base: string, id: string, signal: AbortSignal) => {
          const { file, bytes } = await attachments.readOriginal(
            base,
            id,
            signal,
          );
          if (!supportsFile(file.fileName))
            fail("NOT_SUPPORTED", "File format is not supported");
          // The queued import owns document identity, even when a parser supplies its own.
          const { externalId: _ignored, ...parsed } = await abortable(
            parser.parse(file.fileName, bytes, signal),
            signal,
          );
          const document = {
            ...parsed,
            source: { attachmentId: id, mediaType: file.mediaType },
          };
          if (Array.from(document.text).length > limits.maxDocumentCharacters)
            fail("INVALID_ARGUMENT", "Document exceeds configured length");
          // Validate even an injected parser before its data can reach the index.
          parseKnowledgeRequest({
            version: KNOWLEDGE_PROTOCOL_VERSION,
            method: "documents.import",
            params: { knowledgeBaseId: base, documents: [document] },
          });
          return document;
        }
      : undefined;
  const jobs = new KnowledgeJobs(
    store,
    embedding,
    { maxCharacters, overlapCharacters },
    limits,
    parseFile,
  );
  const retriever = new KnowledgeRetriever(store, embedding, limits);
  const shutdown = new AbortController();
  const inflight = new Set<Promise<KnowledgeResponse>>();
  let closing: Promise<void> | undefined;
  const heartbeat = setInterval(() => {
    try {
      store.heartbeat();
    } catch (error) {
      jobs.fault = safeError(error);
      shutdown.abort();
    }
  }, 5000);
  heartbeat.unref();
  const cleanupTimer = attachments
    ? setInterval(() => {
        void attachments.cleanup().catch(() => {});
      }, 30_000)
    : undefined;
  cleanupTimer?.unref();
  if (attachments) void attachments.cleanup().catch(() => {});

  const capabilities = (
    access: AccessView,
    base?: BaseRow,
  ): KnowledgeCapabilities => ({
    methods: [
      ...supportedMethods,
      ...(parseFile
        ? ([
            "documents.importFiles",
            "documents.preview",
            "documents.reparse",
          ] as const)
        : []),
      ...(attachments
        ? KNOWLEDGE_METHODS.filter((method) =>
            method.startsWith("attachments."),
          )
        : []),
    ].filter((method) => access.methods.has(method)),
    ...(parser && parseFile ? { fileExtensions: parser.extensions } : {}),
    searchModes:
      embedding && (!base || base.embedding_signature === embedding.signature)
        ? ["keyword", "vector", "hybrid"]
        : ["keyword"],
    filterOperators,
    documentSearch: access.methods.has("search"),
    idempotency: true,
    limits: {
      maxSearchResults: 100,
      maxPageSize: 100,
      ...(parser && parseFile ? { maxBatchBytes: parser.maxBatchBytes } : {}),
      maxImportDocuments: limits.maxImportDocuments,
      maxDocumentCharacters: limits.maxDocumentCharacters,
      ...(attachments ? { maxAttachmentBytes } : {}),
    },
  });
  const baseValue = (row: BaseRow, access: AccessView) =>
    store.baseValue(row, capabilities(access, row), jobs.signature);
  const probe = async (signal: AbortSignal): Promise<KnowledgeProbeResult> => {
    const checks: KnowledgeProbeResult["checks"][number][] = [
      { name: "catalog", status: "ok" },
      { name: "search", status: "ok" },
    ];
    store.one("SELECT 1 FROM kb_fts LIMIT 1");
    if (storage) {
      const originalStorage = await storage.probe({ signal });
      checks.push({
        name: "attachments",
        status:
          originalStorage.status === "ready"
            ? "ok"
            : originalStorage.status === "degraded"
              ? "warning"
              : "error",
      });
    }
    if (jobs.fault)
      checks.push({
        name: "jobs",
        status: "error",
        message: "Knowledge jobs are unavailable",
      });
    else checks.push({ name: "jobs", status: "ok" });
    if (embedding) {
      try {
        const response = await abortable(
          embedding.embed(
            [{ title: "", text: "knowledge connectivity probe" }],
            { purpose: "query", signal },
          ),
          signal,
        );
        if (response.length !== 1)
          fail("INVALID_RESPONSE", "Invalid embedding probe response");
        normalized(response[0]!, embedding.dimensions);
        checks.push({ name: "semantic-search", status: "ok" });
      } catch (error) {
        checkSignal(signal);
        checks.push({
          name: "semantic-search",
          status: "error",
          message: "Semantic search is unavailable",
        });
      }
    }
    const mismatched = store.one(
      "SELECT 1 FROM kb_bases b WHERE EXISTS(SELECT 1 FROM kb_documents d WHERE d.base_id=b.id) AND embedding_signature IS NOT ? LIMIT 1",
      jobs.signature,
    );
    if (mismatched)
      checks.push({
        name: "index-configuration",
        status: "warning",
        message:
          "Some knowledge bases require reindexing for the current search configuration",
      });
    return {
      status: jobs.fault
        ? "unavailable"
        : checks.some((check) => check.status !== "ok")
          ? "degraded"
          : "ready",
      checkedAt: now(),
      checks,
    };
  };

  const dispatch = async (
    request: KnowledgeRequest,
    access: AccessView,
    signal: AbortSignal,
  ): Promise<KnowledgeOutput<KnowledgeMethod>> => {
    if (request.method === "service.describe")
      return {
        protocolVersion: KNOWLEDGE_PROTOCOL_VERSION,
        serviceId: store.serviceId,
        capabilities: capabilities(access),
      };
    if (request.method === "service.probe") return probe(signal);
    if (request.method.startsWith("attachments.")) {
      if (!attachments)
        fail("NOT_SUPPORTED", "Attachment storage is not configured");
      const result = await attachments.execute(request, access, signal);
      if (isKnowledgeMutation(request.method))
        void attachments.cleanup().catch(() => {});
      return result;
    }
    if (request.method === "documents.preview") {
      if (!parseFile)
        return fail("NOT_SUPPORTED", "File preview is unavailable");
      const ref = request.params;
      const doc = await parseFile(
        ref.knowledgeBaseId,
        ref.attachmentId,
        signal,
      );
      const chars = Array.from(doc.text);
      return {
        ...ref,
        title: doc.title,
        text: chars.slice(0, 20000).join(""),
        truncated: chars.length > 20000,
        ...(doc.metadata ? { metadata: doc.metadata } : {}),
        ...(parser?.previewWarnings
          ? { warnings: parser.previewWarnings(doc) }
          : {}),
      };
    }
    if (request.method === "search") {
      if (request.params.knowledgeBaseIds.length > 64)
        fail(
          "INVALID_ARGUMENT",
          "A search may select at most 64 knowledge bases",
        );
      return retriever.search(request.params, signal);
    }
    const work = (): KnowledgeOutput<KnowledgeMethod> => {
      const scope = {
        method: request.method,
        subject: access.subjectId,
        grants: access.ids ?? null,
        methods: [...access.methods].sort(),
        params: Object.fromEntries(
          Object.entries(request.params).filter(
            ([key]) => !["cursor", "limit"].includes(key),
          ),
        ),
      };
      switch (request.method) {
        case "bases.list": {
          const where =
            access.ids === undefined
              ? "1"
              : access.ids.length
                ? `id IN (${access.ids.map(() => "?").join(",")})`
                : "0";
          return store.page(
            "kb_bases",
            where,
            [...(access.ids ?? [])],
            request.params,
            scope,
            (row) => baseValue(row as unknown as BaseRow, access),
          );
        }
        case "bases.get":
          return baseValue(store.base(request.params.knowledgeBaseId), access);
        case "bases.create": {
          const stamp = now(),
            id = randomUUID(),
            input = request.params;
          store.run(
            "INSERT INTO kb_bases(id,name,description,metadata_json,created_at,updated_at) VALUES(?,?,?,?,?,?)",
            id,
            input.name,
            input.description ?? null,
            JSON.stringify(input.metadata ?? {}),
            stamp,
            stamp,
          );
          return baseValue(store.base(id), access);
        }
        case "bases.update": {
          const old = store.base(request.params.knowledgeBaseId),
            patch = request.params.patch;
          store.run(
            "UPDATE kb_bases SET name=?,description=?,metadata_json=?,updated_at=? WHERE id=?",
            patch.name ?? old.name,
            patch.description ?? old.description,
            patch.metadata ? JSON.stringify(patch.metadata) : old.metadata_json,
            now(),
            old.id,
          );
          return baseValue(store.base(old.id), access);
        }
        case "bases.delete":
        case "bases.reindex": {
          const base = store.base(request.params.knowledgeBaseId),
            remove = request.method === "bases.delete";
          const total = remove
            ? 1
            : store.one<{ n: number }>(
                "SELECT COUNT(*) n FROM kb_documents WHERE base_id=?",
                base.id,
              )!.n;
          return store.enqueue(
            base.id,
            {
              operation: remove ? "delete-base" : "reindex",
              all: true,
              embeddingSignature: jobs.signature,
            },
            total,
          );
        }
        case "documents.list": {
          store.base(request.params.knowledgeBaseId);
          return store.page(
            "kb_documents",
            "base_id=?",
            [request.params.knowledgeBaseId],
            request.params,
            scope,
            (row) => json<KnowledgeDocumentSummary>(String(row.summary_json)),
          );
        }
        case "documents.get": {
          const doc = store.documentValue(
            store.document(
              request.params.knowledgeBaseId,
              request.params.documentId,
            ),
          );
          const originalId = doc.source?.attachmentId;
          const canReparse = Boolean(
            access.methods.has("documents.reparse") &&
            attachments &&
            parser &&
            originalId &&
            supportsFile(
              attachments.original(doc.knowledgeBaseId, originalId).fileName,
            ),
          );
          return { ...doc, canReparse };
        }
        case "documents.reparse":
        case "documents.importFiles": {
          if (!attachments || !parser || !parseFile)
            return fail("NOT_SUPPORTED", "File ingestion is unavailable");
          const base = request.params.knowledgeBaseId;
          store.base(base);
          jobs.assertProfile(base);
          const replaceId =
            request.method === "documents.reparse"
              ? request.params.documentId
              : request.params.replaceDocumentId;
          const current = replaceId
            ? store.documentValue(store.document(base, replaceId))
            : undefined;
          const ids =
            request.method === "documents.importFiles"
              ? request.params.attachmentIds
              : [
                  current?.source?.attachmentId ??
                    fail("NOT_SUPPORTED", "No saved original"),
                ];
          if (ids.length > limits.maxImportDocuments)
            fail("INVALID_ARGUMENT", "Too many files");
          let total = 0;
          const files = ids.map((attachmentId) => {
            const file = attachments.original(base, attachmentId);
            if (!supportsFile(file.fileName))
              fail("NOT_SUPPORTED", "File format is not supported");
            total += file.sizeBytes;
            return {
              attachmentId,
              ...(current
                ? {
                    replaceDocumentId: current.id,
                    revision: current.revision!,
                    ...(current.externalId
                      ? { externalId: current.externalId }
                      : {}),
                  }
                : { externalId: "original-sha256:" + file.sha256 }),
            };
          });
          if (
            total > parser.maxBatchBytes ||
            new Set(files.map((file) => file.externalId)).size !== files.length
          )
            fail("INVALID_ARGUMENT", "Batch too large or duplicate files");
          return store.enqueue(
            base,
            {
              operation: "import",
              files,
              duplicatePolicy:
                request.method === "documents.reparse"
                  ? "replace"
                  : (request.params.duplicatePolicy ?? "reject"),
              embeddingSignature: jobs.signature,
            },
            files.length,
          );
        }
        case "documents.import": {
          const input = request.params;
          for (const document of input.documents)
            if (document.source?.attachmentId !== undefined) {
              if (!attachments)
                fail("NOT_SUPPORTED", "Attachment storage is not configured");
              attachments.assertReference(
                input.knowledgeBaseId,
                document.source.attachmentId,
              );
            }
          store.base(input.knowledgeBaseId);
          jobs.assertProfile(input.knowledgeBaseId);
          if (
            input.documents.length > limits.maxImportDocuments ||
            input.documents.some(
              (document) =>
                Array.from(document.text).length > limits.maxDocumentCharacters,
            )
          )
            fail(
              "INVALID_ARGUMENT",
              "Document import exceeds configured limits",
            );
          return store.enqueue(
            input.knowledgeBaseId,
            {
              operation: "import",
              documents: input.documents,
              duplicatePolicy: input.duplicatePolicy ?? "reject",
              embeddingSignature: jobs.signature,
            },
            input.documents.length,
          );
        }
        case "documents.delete":
        case "documents.reindex": {
          const input = request.params;
          store.base(input.knowledgeBaseId);
          if (input.documentIds.length > 1000)
            fail("INVALID_ARGUMENT", "Too many document targets");
          for (const id of input.documentIds)
            store.document(input.knowledgeBaseId, id);
          if (request.method === "documents.reindex")
            jobs.assertProfile(input.knowledgeBaseId);
          return store.enqueue(
            input.knowledgeBaseId,
            {
              operation:
                request.method === "documents.delete"
                  ? "delete-documents"
                  : "reindex",
              documentIds: input.documentIds,
              embeddingSignature: jobs.signature,
            },
            input.documentIds.length,
          );
        }
        case "chunks.list": {
          const doc = store.document(
            request.params.knowledgeBaseId,
            request.params.documentId,
          );
          return store.page(
            "kb_chunks",
            "base_id=? AND document_id=?",
            [doc.base_id, doc.id],
            request.params,
            {
              ...scope,
              revision: doc.revision,
              indexRevision: store.base(doc.base_id).generation,
            },
            (row) =>
              store.chunkValue({
                data_json: String(row.data_json),
                summary_json: doc.summary_json,
              }),
          );
        }
        case "chunks.get": {
          const doc = store.document(
            request.params.knowledgeBaseId,
            request.params.documentId,
          );
          const row =
            store.one<{ data_json: string }>(
              "SELECT data_json FROM kb_chunks WHERE id=? AND base_id=? AND document_id=?",
              request.params.chunkId,
              doc.base_id,
              doc.id,
            ) ?? fail("NOT_FOUND", "Knowledge chunk not found");
          return store.chunkValue({ ...row, summary_json: doc.summary_json });
        }
        case "jobs.list":
          return store.page(
            "kb_jobs",
            "base_id=?",
            [request.params.knowledgeBaseId],
            request.params,
            scope,
            (row) => json<KnowledgeJob>(String(row.job_json)),
          );
        case "jobs.get":
          return store.job(
            request.params.knowledgeBaseId,
            request.params.jobId,
          );
        case "jobs.cancel":
          return jobs.cancel(
            request.params.knowledgeBaseId,
            request.params.jobId,
          );
      }
      fail("NOT_SUPPORTED", "Knowledge operation is unavailable");
    };
    const result = isKnowledgeMutation(request.method)
      ? store.receipt(
          access.subjectId,
          request.idempotencyKey,
          hash({ method: request.method, params: request.params }),
          work,
        )
      : work();
    if (
      request.method === "jobs.cancel" &&
      (result as KnowledgeJob).state === "cancelling"
    )
      jobs.interrupt((result as KnowledgeJob).id);
    if (isKnowledgeMutation(request.method)) jobs.wake();
    return result;
  };
  const createTransport = (context: KnowledgeAccess): KnowledgeTransport => {
    const access = view(context);
    return Object.freeze({
      version: KNOWLEDGE_PROTOCOL_VERSION,
      request(raw, callOptions) {
        const operation = (async (): Promise<KnowledgeResponse> => {
          const requestId = randomUUID();
          try {
            if (closing || shutdown.signal.aborted)
              fail("UNAVAILABLE", "Knowledge service is closed or unavailable");
            const request = parseKnowledgeRequest(raw);
            if (Buffer.byteLength(canonical(request)) > 16 * 1024 * 1024)
              fail("INVALID_ARGUMENT", "Knowledge request exceeds 16 MiB");
            const signal = callOptions?.signal
              ? AbortSignal.any([callOptions.signal, shutdown.signal])
              : shutdown.signal;
            checkSignal(signal);
            store.assertOwner();
            authorize(request, access);
            if (jobs.fault && request.method !== "service.probe")
              fail("UNAVAILABLE", "Knowledge jobs are unavailable");
            const value = await dispatch(request, access, signal);
            const response = parseKnowledgeResponse(request.method, {
              version: KNOWLEDGE_PROTOCOL_VERSION,
              ok: true,
              value,
              requestId,
            });
            if (response.ok)
              validateKnowledgeResult(
                request.method,
                request.params,
                response.value,
              );
            return response;
          } catch (error) {
            return {
              version: KNOWLEDGE_PROTOCOL_VERSION,
              ok: false,
              error: safeError(error),
              requestId,
            };
          }
        })();
        inflight.add(operation);
        void operation.finally(() => inflight.delete(operation));
        return operation;
      },
    } satisfies KnowledgeTransport);
  };
  const transport = createTransport({ subjectId: "host" });
  const client: KnowledgeClient = createTransportClient(transport);
  jobs.wake();
  return Object.freeze({
    ...client,
    transport,
    createTransport,
    createAttachmentGateway(context: KnowledgeAccess) {
      if (!attachments)
        fail("NOT_SUPPORTED", "Attachment storage is not configured");
      const access = view(context);
      if (closing || shutdown.signal.aborted)
        fail("UNAVAILABLE", "Knowledge service is closed");
      return attachments.gateway(access, shutdown.signal);
    },
    close() {
      closing ??= (async () => {
        shutdown.abort();
        clearInterval(heartbeat);
        clearInterval(cleanupTimer);
        await jobs.stop();
        await Promise.allSettled([...inflight]);
        try {
          await attachments?.close();
        } finally {
          store.close();
        }
      })();
      return closing;
    },
  });
}
