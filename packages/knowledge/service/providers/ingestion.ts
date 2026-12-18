import { createHash, randomUUID } from "node:crypto";
import {
  KNOWLEDGE_PROTOCOL_VERSION,
  parseKnowledgeResponse,
  type KnowledgeAttachment,
  type KnowledgeAttachmentByteGateway,
  type KnowledgeCapabilities,
  type KnowledgeFileImportInput,
  type KnowledgeFilePreview,
  type KnowledgeJob,
} from "@mewvis/knowledge-sdk";
import { checkSignal, fail, now, positive } from "../util.js";
import type { KnowledgeHandlers } from "@mewvis/knowledge-sdk";

export interface KnowledgeIngestionFile {
  readonly fileName: string;
  readonly mediaType: string;
  readonly sha256: string;
  /** Verified immutable bytes. Can be passed directly to fetch or FormData. */
  readonly body: Blob;
}
export type KnowledgeIngestionJob = Omit<
  KnowledgeJob,
  "knowledgeBaseId" | "kind"
>;
export type KnowledgeIngestionBatch = Omit<
  KnowledgeFileImportInput,
  "knowledgeBaseId" | "attachmentIds"
> & {
  readonly files: readonly KnowledgeIngestionFile[];
};

export interface KnowledgeFileIngestion {
  readonly extensions?: readonly string[];
  readonly maxAttachmentBytes?: number;
  readonly maxBatchBytes?: number;
  readonly maxImportDocuments?: number;
  /** Total reservation across pending and ready uploads in this provider. */
  readonly maxStagedBytes?: number;
  readonly expiryMs?: number;
  preview?(
    file: KnowledgeIngestionFile,
    signal: AbortSignal,
  ): Promise<Omit<KnowledgeFilePreview, "knowledgeBaseId" | "attachmentId">>;
  /** Take ownership of the bytes before returning. Non-terminal receipts require getJob. */
  importFiles(
    batch: KnowledgeIngestionBatch,
    signal: AbortSignal,
  ): Promise<KnowledgeIngestionJob>;
  getJob?(jobId: string, signal: AbortSignal): Promise<KnowledgeIngestionJob>;
  cancelJob?(
    jobId: string,
    signal: AbortSignal,
  ): Promise<KnowledgeIngestionJob>;
}

interface Upload {
  readonly owner: string;
  readonly expires: number;
  readonly timer: NodeJS.Timeout;
  attachment: KnowledgeAttachment;
  file?: KnowledgeIngestionFile;
  busy: boolean;
}

/** Temporary originals only. The source owns parsing, indexing, jobs and durable storage. */
export function createFileIngestion(
  baseId: string,
  source: KnowledgeFileIngestion,
) {
  const capacity = positive(source.maxStagedBytes, 64 * 1024 * 1024);
  const maxBatchBytes = positive(source.maxBatchBytes, capacity, capacity);
  const maxAttachmentBytes = positive(
    source.maxAttachmentBytes,
    Math.min(maxBatchBytes, 32 * 1024 * 1024),
    maxBatchBytes,
  );
  const maxImportDocuments = positive(source.maxImportDocuments, 100, 256);
  const expiry = positive(source.expiryMs, 15 * 60_000, 2_147_483_647);
  const extensions = source.extensions?.map((ext) => ext.toLowerCase());
  if (
    typeof source.importFiles !== "function" ||
    (source.cancelJob && !source.getJob)
  )
    fail("INVALID_ARGUMENT", "Invalid file ingestion callbacks");
  const uploads = new Map<string, Upload>();
  let reserved = 0;

  function checkBase(id: string) {
    if (id !== baseId) fail("NOT_FOUND", "Unknown base");
  }
  function release(id: string) {
    const entry = uploads.get(id);
    if (!entry) return;
    clearTimeout(entry.timer);
    reserved -= entry.attachment.sizeBytes;
    uploads.delete(id);
  }
  function get(id: string, owner?: string) {
    const entry = uploads.get(id);
    if (
      !entry ||
      entry.expires <= Date.now() ||
      (owner !== undefined && entry.owner !== owner)
    )
      return fail("NOT_FOUND", "Unknown or expired upload");
    if (entry.busy) fail("CONFLICT", "Upload is in use");
    return entry;
  }
  function unlock(entry: Upload) {
    entry.busy = false;
    if (entry.expires <= Date.now()) release(entry.attachment.id);
  }
  function ready(entry: Upload) {
    if (entry.attachment.state !== "ready" || !entry.file)
      return fail("NOT_READY", "Upload is not complete");
    return entry.file;
  }

  const bytes: KnowledgeAttachmentByteGateway = {
    async download() {
      return fail("NOT_SUPPORTED", "Temporary uploads cannot be downloaded");
    },
    async upload(id, body, options) {
      const entry = get(id);
      if (entry.file) fail("CONFLICT", "File already uploaded");
      const { fileName, sizeBytes, mediaType, sha256 } = entry.attachment;
      checkSignal(options?.signal);
      entry.busy = true;
      try {
        const content = new Uint8Array(sizeBytes);
        let offset = 0;
        for await (const chunk of body) {
          checkSignal(options?.signal);
          if (Date.now() >= entry.expires) fail("NOT_FOUND", "Expired upload");
          if (offset + chunk.byteLength > sizeBytes)
            fail("INVALID_ARGUMENT", "File exceeds declared size");
          content.set(chunk, offset);
          offset += chunk.byteLength;
        }
        checkSignal(options?.signal);
        if (
          offset !== sizeBytes ||
          createHash("sha256").update(content).digest("hex") !== sha256
        )
          fail("INVALID_ARGUMENT", "Upload size or digest mismatch");
        entry.file = {
          fileName,
          mediaType,
          sha256,
          body: new Blob([content], { type: mediaType }),
        };
      } catch (error) {
        release(id);
        throw error;
      } finally {
        unlock(entry);
      }
    },
  };
  const job = (result: KnowledgeIngestionJob): KnowledgeJob => ({
    ...result,
    knowledgeBaseId: baseId,
    kind: "import",
  });
  const handlers: KnowledgeHandlers = {
    "attachments.createUpload"(params, { subjectKey }) {
      checkBase(params.knowledgeBaseId);
      if (
        extensions &&
        !extensions.some((ext) => params.fileName.toLowerCase().endsWith(ext))
      )
        fail("NOT_SUPPORTED", "Unsupported file extension");
      if (params.sizeBytes > maxAttachmentBytes)
        fail("INVALID_ARGUMENT", "File exceeds provider limit");
      if (uploads.size >= 256 || reserved + params.sizeBytes > capacity)
        fail("RATE_LIMITED", "Temporary file capacity exceeded");
      const id = randomUUID();
      const stamp = now();
      const attachment: KnowledgeAttachment = {
        ...params,
        id,
        state: "pending",
        createdAt: stamp,
        updatedAt: stamp,
      };
      const expires = Date.now() + expiry;
      const timer = setTimeout(() => {
        if (!uploads.get(id)?.busy) release(id);
      }, expiry).unref();
      uploads.set(id, {
        attachment,
        owner: subjectKey,
        expires,
        timer,
        busy: false,
      });
      reserved += params.sizeBytes;
      // Only the service gateway sees this internal token. The client receives a separate scoped grant.
      return {
        attachment,
        transfer: {
          kind: "host",
          token: id,
          expiresAt: new Date(expires).toISOString(),
        },
      };
    },
    "attachments.completeUpload"(ref, { subjectKey }) {
      checkBase(ref.knowledgeBaseId);
      const entry = get(ref.attachmentId, subjectKey);
      if (!entry.file) fail("NOT_READY", "File bytes are missing");
      if (entry.attachment.state !== "ready")
        entry.attachment = {
          ...entry.attachment,
          updatedAt: now(),
          state: "ready",
        };
      return entry.attachment;
    },
    "attachments.abortUpload"(ref, { subjectKey }) {
      checkBase(ref.knowledgeBaseId);
      const entry = get(ref.attachmentId, subjectKey);
      if (entry.attachment.state !== "pending")
        fail("CONFLICT", "Upload already complete");
      release(ref.attachmentId);
      return { ...ref, aborted: true };
    },
    "attachments.delete"(ref, { subjectKey }) {
      checkBase(ref.knowledgeBaseId);
      ready(get(ref.attachmentId, subjectKey));
      release(ref.attachmentId);
      return { ...ref, deleted: true };
    },
    ...(source.preview
      ? {
          async "documents.preview"(ref, { subjectKey, signal }) {
            checkBase(ref.knowledgeBaseId);
            const entry = get(ref.attachmentId, subjectKey);
            const file = ready(entry);
            entry.busy = true;
            try {
              return {
                ...(await source.preview!({ ...file }, signal)),
                ...ref,
              };
            } finally {
              unlock(entry);
            }
          },
        }
      : {}),
    async "documents.importFiles"(input, { subjectKey, signal }) {
      const { knowledgeBaseId, attachmentIds, ...policy } = input;
      checkBase(knowledgeBaseId);
      if (attachmentIds.length > maxImportDocuments)
        fail("INVALID_ARGUMENT", "Too many files");
      const entries = attachmentIds.map((id) => get(id, subjectKey));
      const files = entries.map((entry) => ({ ...ready(entry) }));
      if (files.reduce((n, file) => n + file.body.size, 0) > maxBatchBytes)
        fail("INVALID_ARGUMENT", "Batch exceeds provider limit");
      for (const entry of entries) entry.busy = true;
      try {
        const receipt = await source.importFiles({ ...policy, files }, signal);
        if (
          !source.getJob &&
          ["queued", "running", "cancelling"].includes(receipt.state)
        )
          fail("INVALID_RESPONSE", "Asynchronous imports require task lookup");
        const result = parseKnowledgeResponse("documents.importFiles", {
          version: KNOWLEDGE_PROTOCOL_VERSION,
          ok: true,
          value: job(receipt),
        });
        if (!result.ok)
          return fail("INVALID_RESPONSE", "Invalid import receipt");
        for (const id of attachmentIds) release(id);
        return result.value;
      } finally {
        for (const entry of entries) unlock(entry);
      }
    },
    ...(source.getJob
      ? {
          async "jobs.get"({ knowledgeBaseId, jobId }, { signal }) {
            checkBase(knowledgeBaseId);
            return job(await source.getJob!(jobId, signal));
          },
        }
      : {}),
    ...(source.cancelJob
      ? {
          async "jobs.cancel"({ knowledgeBaseId, jobId }, { signal }) {
            checkBase(knowledgeBaseId);
            return job(await source.cancelJob!(jobId, signal));
          },
        }
      : {}),
  };
  const capabilities: Partial<KnowledgeCapabilities> = {
    ...(extensions ? { fileExtensions: extensions } : {}),
    limits: { maxAttachmentBytes, maxImportDocuments, maxBatchBytes },
  };
  return {
    capabilities,
    handlers,
    bytes,
    close() {
      for (const id of uploads.keys()) release(id);
    },
  };
}
