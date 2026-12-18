import { Readable } from "node:stream";
import { createKnowledgeHttpTransport } from "@mewvis/knowledge-sdk/http";
import type { KnowledgeServiceOptions } from "../../types.js";
import { fail } from "../../util.js";
import { createKnowledgeProviderService } from "../adapter.js";

export async function createRemoteKnowledgeService(
  config: {
    endpoint: string;
    credentialRef?: string;
    transferOrigins?: readonly string[];
  },
  options: KnowledgeServiceOptions,
) {
  const fetcher = options.fetch ?? globalThis.fetch;
  const headers = async () => {
    const result: Record<string, string> = { "x-knowledge-forwarded": "1" };
    if (config.credentialRef) {
      const credential = await options.resolveCredential?.(
        config.credentialRef,
      );
      if (!credential || /\s/.test(credential))
        fail("UNAUTHENTICATED", "Missing upstream credential");
      result.authorization = "Bearer " + credential;
    }
    return result;
  };
  const files = new URL(config.endpoint);
  files.pathname = files.pathname.replace(/\/$/, "") + "/files";
  const transport = createKnowledgeHttpTransport({
    endpoint: config.endpoint,
    headers,
    fetch: fetcher,
  });
  async function transfer(
    token: string,
    signal?: AbortSignal,
    body?: AsyncIterable<Uint8Array>,
  ) {
    const init: RequestInit & { duplex?: "half" } = {
      method: body ? "PUT" : "GET",
      headers: { ...(await headers()), "x-knowledge-transfer": token },
      redirect: "error",
      credentials: "omit",
      ...(signal ? { signal } : {}),
      ...(body
        ? {
            body: Readable.toWeb(
              Readable.from(body),
            ) as ReadableStream<Uint8Array>,
            duplex: "half" as const,
          }
        : {}),
    };
    const response = await fetcher(files, init);
    if (!response.ok) {
      await response.body?.cancel();
      fail(
        response.status === 403 || response.status === 401
          ? "PERMISSION_DENIED"
          : "UNAVAILABLE",
        "Upstream file transfer failed",
      );
    }
    return response;
  }
  return createKnowledgeProviderService(
    {
      transport,
      bytes: {
        async upload(token, body, context) {
          const res = await transfer(token, context?.signal, body);
          await res.body?.cancel();
        },
        async download(token, context) {
          const res = await transfer(token, context?.signal);
          const size = res.headers.get("content-length");
          const mediaType =
            res.headers.get("content-type") ?? "application/octet-stream";
          const name = res.headers
            .get("content-disposition")
            ?.match(/filename\*=UTF-8''([^;]+)/i)?.[1];
          if (
            !res.body ||
            !size ||
            !/^\d+$/.test(size) ||
            !Number.isSafeInteger(Number(size)) ||
            !/^[-\w.+]+\/[-\w.+]+$/.test(mediaType)
          ) {
            await res.body?.cancel();
            return fail("INVALID_RESPONSE", "Invalid upstream file response");
          }
          return {
            body: Readable.fromWeb(
              res.body as import("node:stream/web").ReadableStream<Uint8Array>,
            ),
            fileName: name ? decodeURIComponent(name) : "original",
            sizeBytes: Number(size),
            mediaType,
          };
        },
      },
    },
    config.transferOrigins,
  );
}
