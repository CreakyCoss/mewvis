import type { KnowledgeConnection } from "../index.js";
import type { KnowledgeTransport } from "../contracts.js";
import { KnowledgeError } from "../errors.js";
import { createTransportClient } from "./client.js";
import { createFileActions } from "./files.js";
import { createKnowledgeHttpTransport } from "./http.js";

/** 业务操作和文件传输都绑定到同一个已保存的连接。 */
export function openHttpConnection(
  options: {
    endpoint: string;
    headers: Record<string, string>;
    fetch: typeof globalThis.fetch;
  },
  onClose: () => void,
): KnowledgeConnection {
  const rpc = createKnowledgeHttpTransport(options);
  const filesUrl = options.endpoint + "/files";
  const fetcher = options.fetch;
  async function transfer(
    token: string,
    body: File | undefined,
    signal: AbortSignal,
  ) {
    const headers = new Headers(options.headers);
    headers.set("x-knowledge-transfer", token);
    if (body)
      headers.set("content-type", body.type || "application/octet-stream");
    const response = await fetcher(filesUrl, {
      method: body ? "PUT" : "GET",
      ...(body ? { body } : {}),
      headers,
      signal,
      redirect: "error",
      credentials: "omit",
      cache: "no-store",
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => {});
      throw new KnowledgeError({
        code:
          response.status === 401
            ? "UNAUTHENTICATED"
            : response.status === 403
              ? "PERMISSION_DENIED"
              : "TRANSPORT_ERROR",
        message: "File transfer failed",
      });
    }
    return response;
  }
  const shutdown = new AbortController();
  const transport: KnowledgeTransport = {
    version: rpc.version,
    request(input, opts) {
      if (shutdown.signal.aborted)
        throw new KnowledgeError({
          code: "UNAVAILABLE",
          message: "Connection closed",
        });
      return rpc.request(input, {
        signal: opts?.signal
          ? AbortSignal.any([shutdown.signal, opts.signal])
          : shutdown.signal,
      });
    },
  };
  const timeoutMs = 60000;
  const client = createTransportClient(transport, { timeoutMs });
  const files = createFileActions(client, transfer, shutdown.signal, timeoutMs);
  return Object.freeze({
    ...client,
    attachments: Object.freeze({
      ...client.attachments,
      upload: files.upload,
      download: files.download,
    }),
    documents: Object.freeze({
      ...client.documents,
      upload: files.uploadDocuments,
    }),
    async close() {
      if (shutdown.signal.aborted) return;
      shutdown.abort();
      onClose();
    },
  });
}
