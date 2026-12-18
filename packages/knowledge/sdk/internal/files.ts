import { KnowledgeError } from "../errors.js";
import { KNOWLEDGE_PROTOCOL_VERSION } from "../contracts.js";
import { parseKnowledgeRequest } from "./protocol.js";
import type {
  KnowledgeClient,
  KnowledgeAttachmentReference,
  KnowledgeAttachmentTransfer,
  KnowledgeProvider,
  KnowledgeUploadInput,
  KnowledgeMutationOptions,
  KnowledgeRequestOptions,
  KnowledgeCapabilities,
  KnowledgeAttachment,
} from "../index.js";
export interface OriginalFile {
  bytes: Uint8Array;
  fileName: string;
  mediaType: string;
}
async function sha256(bytes: ArrayBuffer) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

/** Never send host authentication, cookies or connection headers to an external transfer URL. */
async function direct(
  transfer: Extract<KnowledgeAttachmentTransfer, { kind: "http" }>,
  body?: File,
  signal?: AbortSignal,
) {
  if (Date.parse(transfer.expiresAt) <= Date.now())
    throw new KnowledgeError({
      code: "NOT_READY",
      message: "文件传输授权已过期，请重新操作。",
    });
  try {
    const response = await fetch(transfer.url, {
      method: transfer.method,
      headers: new Headers(transfer.headers),
      ...(body ? { body } : {}),
      ...(signal ? { signal } : {}),
      redirect: "error",
      credentials: "omit",
      mode: "cors",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    if (response.ok) return response;
    await response.body?.cancel();
  } catch {
    signal?.throwIfAborted();
  }
  throw new KnowledgeError({
    code: "TRANSPORT_ERROR",
    message: "原件传输失败，请检查文件服务授权后重试。",
  });
}

/** Verify the exact bytes before opening a downloaded original, even for a signed URL. */
async function readVerified(response: Response, size: number, digest: string) {
  const reader = response.body?.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (reader) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.byteLength;
      if (length > size) throw new Error();
      chunks.push(part.value);
    }
    if (length !== size) throw new Error();
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const part of chunks) {
      bytes.set(part, offset);
      offset += part.byteLength;
    }
    if ((await sha256(bytes.buffer)) !== digest) throw new Error();
    return bytes;
  } catch {
    await reader?.cancel().catch(() => {});
    throw new KnowledgeError({
      code: "INVALID_RESPONSE",
      message: "原件传输或校验失败，请重新下载。",
    });
  } finally {
    reader?.releaseLock();
  }
}

function failure(message: string): never {
  throw new KnowledgeError({ code: "INVALID_ARGUMENT", message });
}

export function createFileActions(
  client: KnowledgeClient,
  provider: KnowledgeProvider,
  shutdown: AbortSignal,
  defaultTimeout?: number,
) {
  function signalFor(options: KnowledgeRequestOptions) {
    const signals = [shutdown];
    if (options.signal) signals.push(options.signal);
    const timeout = options.timeoutMs ?? defaultTimeout;
    if (timeout !== undefined) {
      if (!Number.isSafeInteger(timeout) || timeout < 1 || timeout > 2147483647)
        failure("Invalid timeout");
      signals.push(AbortSignal.timeout(timeout));
    }
    return AbortSignal.any(signals);
  }
  async function transfer(
    grant: KnowledgeAttachmentTransfer,
    signal: AbortSignal,
    body?: File,
  ) {
    signal.throwIfAborted();
    if (Date.parse(grant.expiresAt) <= Date.now())
      throw new KnowledgeError({
        code: "NOT_READY",
        message: "文件传输授权已过期。",
      });
    if (grant.kind === "http") return direct(grant, body, signal);
    if (provider.transfer) return provider.transfer(grant.token, body, signal);
    if (!provider.bytes)
      throw new KnowledgeError({
        code: "NOT_SUPPORTED",
        message: "No file transfer channel",
      });
    if (body) {
      await provider.bytes.upload(
        grant.token,
        (async function* () {
          yield new Uint8Array(await body.arrayBuffer());
        })(),
        { signal },
      );
      return new Response(null);
    }
    const file = await provider.bytes.download(grant.token, { signal });
    const reader = file.body[Symbol.asyncIterator]();
    return new Response(
      new ReadableStream<Uint8Array>({
        async pull(controller) {
          signal.throwIfAborted();
          const { done, value } = await reader.next();
          if (done) controller.close();
          else controller.enqueue(value);
        },
        async cancel() {
          await reader.return?.();
        },
      }),
    );
  }
  async function download(
    reference: KnowledgeAttachmentReference,
    options: KnowledgeRequestOptions = {},
  ): Promise<OriginalFile> {
    const signal = signalFor(options);
    const metadata = await client.attachments.get(reference, { signal });
    const grant = await client.attachments.createDownload(reference, {
      signal,
    });
    const response = await transfer(grant.transfer, signal);
    return {
      bytes: await readVerified(response, metadata.sizeBytes, metadata.sha256),
      fileName: metadata.fileName,
      mediaType: metadata.mediaType,
    };
  }
  async function uploadOne(
    knowledgeBaseId: string,
    file: File,
    signal: AbortSignal,
    caps: KnowledgeCapabilities,
  ) {
    signal.throwIfAborted();
    if (
      !caps.methods.includes("attachments.createUpload") ||
      !caps.methods.includes("attachments.completeUpload")
    )
      throw new KnowledgeError({
        code: "NOT_SUPPORTED",
        message: "File upload is unavailable",
      });
    if (
      !file ||
      typeof file.name !== "string" ||
      typeof file.arrayBuffer !== "function"
    )
      failure("Expected a file");
    if (file.size > (caps.limits?.maxAttachmentBytes ?? Infinity))
      failure("File exceeds the transfer limit");
    const mutation = () =>
      caps.idempotency
        ? { signal, idempotencyKey: crypto.randomUUID() }
        : { signal };
    const digest = await sha256(await file.arrayBuffer());
    const upload = await client.attachments.createUpload(
      {
        knowledgeBaseId,
        fileName: file.name,
        mediaType: file.type || "application/octet-stream",
        sizeBytes: file.size,
        sha256: digest,
      },
      mutation(),
    );
    const ref = { knowledgeBaseId, attachmentId: upload.attachment.id };
    try {
      const response = await transfer(upload.transfer, signal, file);
      await response.body?.cancel().catch(() => {});
      const confirmed = await client.attachments.completeUpload(
        ref,
        mutation(),
      );
      if (confirmed.sha256 !== digest || confirmed.sizeBytes !== file.size)
        throw new KnowledgeError({
          code: "INVALID_RESPONSE",
          message: "服务确认的原件与所选文件不一致。",
        });
      return confirmed;
    } catch (error) {
      if (caps.methods.includes("attachments.abortUpload"))
        await client.attachments
          .abortUpload(ref, { timeoutMs: 5000 })
          .catch(() => {});
      throw error;
    }
  }
  async function upload(
    input: { knowledgeBaseId: string; file: File },
    options: KnowledgeRequestOptions = {},
  ) {
    const signal = signalFor(options);
    const { capabilities } = await client.service.describe({ signal });
    return uploadOne(input.knowledgeBaseId, input.file, signal, capabilities);
  }
  async function uploadDocuments(
    input: KnowledgeUploadInput,
    options: KnowledgeMutationOptions = {},
  ) {
    if (
      !Array.isArray(input?.files) ||
      !input.files.length ||
      input.files.some((f) => !f || typeof f.arrayBuffer !== "function") ||
      "attachmentIds" in input
    )
      failure("Invalid file batch");
    const { files, ...params } = input;
    // Validate all RPC fields before uploading the first byte. Actual IDs come from completeUpload.
    parseKnowledgeRequest({
      version: KNOWLEDGE_PROTOCOL_VERSION,
      method: "documents.importFiles",
      params: { ...params, attachmentIds: files.map((_, i) => String(i)) },
      ...(options.idempotencyKey === undefined
        ? {}
        : { idempotencyKey: options.idempotencyKey }),
    });
    const { knowledgeBaseId } = params;
    const signal = signalFor(options);
    const { capabilities: caps } = await client.service.describe({ signal });
    if (
      ![
        "attachments.createUpload",
        "attachments.completeUpload",
        "documents.importFiles",
      ].every((m) => caps.methods.includes(m))
    )
      throw new KnowledgeError({
        code: "NOT_SUPPORTED",
        message: "File import is unavailable",
      });
    if (options.idempotencyKey && !caps.idempotency)
      throw new KnowledgeError({
        code: "NOT_SUPPORTED",
        message: "Idempotency unavailable",
      });
    if (
      files.length > (caps.limits?.maxImportDocuments ?? Infinity) ||
      files.reduce((n, file) => n + file.size, 0) >
        (caps.limits?.maxBatchBytes ?? Infinity)
    )
      failure("Invalid import batch");
    const attachmentIds: string[] = [];
    try {
      for (const file of files) {
        const attachment: KnowledgeAttachment = await uploadOne(
          knowledgeBaseId,
          file,
          signal,
          caps,
        );
        attachmentIds.push(attachment.id);
      }
    } catch (error) {
      if (caps.methods.includes("attachments.delete"))
        await Promise.allSettled(
          attachmentIds.map((attachmentId) =>
            client.attachments.delete(
              { knowledgeBaseId, attachmentId },
              { timeoutMs: 5000 },
            ),
          ),
        );
      throw error;
    }
    // Once submitted the service may have accepted the files, even on a timeout.
    return client.documents.importFiles(
      { ...params, attachmentIds },
      { ...options, signal },
    );
  }
  return { upload, download, uploadDocuments };
}
