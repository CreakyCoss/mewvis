import { createTransportClient } from "@mewvis/knowledge-sdk/protocol";
import { parseKnowledgeTransferOrigins } from "./transfer.js";
import { randomUUID } from "node:crypto";
import {
  KNOWLEDGE_PROTOCOL_VERSION,
  isKnowledgeMethod,
  KnowledgeError,
  parseKnowledgeRequest,
  parseKnowledgeResponse,
  validateKnowledgeResult,
  type KnowledgeAttachmentByteGateway,
  type KnowledgeAttachmentDownload,
  type KnowledgeAttachmentUpload,
  type KnowledgeBase,
  type KnowledgeCapabilities,
  type KnowledgePage,
  type KnowledgeServiceDescription,
  type KnowledgeTransport,
} from "@mewvis/knowledge-sdk";
import type { KnowledgeAccess, KnowledgeService } from "../index.js";
import { authorize, view } from "../access.js";
import { checkSignal, fail, hash, safeError } from "../util.js";

import type { KnowledgeProvider } from "@mewvis/knowledge-sdk";
/** Adapt an existing service. The caller controls identity and grants, never RPC parameters. */
export function createKnowledgeProviderService(
  provider: KnowledgeProvider,
  origins: readonly string[] = [],
): KnowledgeService {
  const transferOrigins = parseKnowledgeTransferOrigins(origins);
  const canTransfer = Boolean(provider?.bytes || transferOrigins.length);
  if (
    provider?.transport?.version !== KNOWLEDGE_PROTOCOL_VERSION ||
    typeof provider.transport.request !== "function" ||
    (provider.bytes !== undefined &&
      (typeof provider.bytes?.upload !== "function" ||
        typeof provider.bytes?.download !== "function")) ||
    (provider.forSubject !== undefined &&
      typeof provider.forSubject !== "function") ||
    (provider.close !== undefined && typeof provider.close !== "function")
  )
    fail("INVALID_ARGUMENT", "Invalid knowledge provider implementation");
  const methods = provider.methods && new Set(provider.methods);
  if (
    !canTransfer &&
    (methods?.has("attachments.createUpload") ||
      methods?.has("attachments.createDownload"))
  )
    fail(
      "INVALID_ARGUMENT",
      "File transfers require a byte gateway or trusted transfer origins",
    );
  const instance = randomUUID();
  const shutdown = new AbortController();
  const grants = new Map<
    string,
    {
      owner: string;
      base: string;
      token: string;
      method: "GET" | "PUT";
      expires: number;
    }
  >();
  const combined = (signal?: AbortSignal) =>
    signal ? AbortSignal.any([shutdown.signal, signal]) : shutdown.signal;
  function createTransport(context: KnowledgeAccess): KnowledgeTransport {
    const access = view(context);
    const target =
      provider.forSubject?.(hash([instance, access.subjectId])) ??
      provider.transport;
    const visible = (id: string) => !access.ids || access.ids.includes(id);
    const capabilities = (c: KnowledgeCapabilities): KnowledgeCapabilities => ({
      ...c,
      methods: c.methods.filter(
        (method) =>
          isKnowledgeMethod(method) &&
          access.methods.has(method) &&
          (!methods || methods.has(method)) &&
          (canTransfer ||
            ![
              "attachments.createUpload",
              "attachments.createDownload",
            ].includes(method)),
      ),
    });
    const base = (item: KnowledgeBase) => ({
      ...item,
      capabilities: capabilities(item.capabilities),
    });
    return {
      version: KNOWLEDGE_PROTOCOL_VERSION,
      async request(raw, options) {
        const signal = combined(options?.signal);
        try {
          if (shutdown.signal.aborted)
            fail("UNAVAILABLE", "Knowledge service is closed");
          checkSignal(signal);
          const input = parseKnowledgeRequest(raw);
          authorize(input, access);
          const { method, params } = input;
          if (methods && !methods.has(method))
            fail("NOT_SUPPORTED", "Knowledge operation is unavailable");
          if (
            !canTransfer &&
            (method === "attachments.createUpload" ||
              method === "attachments.createDownload")
          )
            fail("NOT_SUPPORTED", "Attachment transfers are unavailable");
          const upstream = input.idempotencyKey
            ? parseKnowledgeRequest({
                ...input,
                idempotencyKey: hash([access.subjectId, input.idempotencyKey]),
              })
            : input;
          const response = parseKnowledgeResponse(
            method,
            await target.request(upstream, { signal }),
            { stripUnknown: true },
          );
          checkSignal(signal);
          if (!response.ok) return response;
          validateKnowledgeResult(method, params, response.value);
          let value = response.value;
          if (method === "service.describe") {
            const description = value as KnowledgeServiceDescription;
            value = {
              ...description,
              capabilities: capabilities(description.capabilities),
            };
          } else if (method === "bases.list") {
            const page = value as KnowledgePage<KnowledgeBase>;
            value = {
              items: page.items.filter((item) => visible(item.id)).map(base),
              nextCursor: page.nextCursor,
            };
          } else if (
            method === "bases.get" ||
            method === "bases.update" ||
            method === "bases.create"
          ) {
            value = base(value as KnowledgeBase);
          } else if (
            method === "attachments.createUpload" ||
            method === "attachments.createDownload"
          ) {
            const transfer = (
              value as KnowledgeAttachmentUpload | KnowledgeAttachmentDownload
            ).transfer;
            const expires = Date.parse(transfer.expiresAt);
            if (expires <= Date.now())
              fail(
                "INVALID_RESPONSE",
                "Provider returned an expired file transfer",
              );
            if (transfer.kind === "http") {
              if (!transferOrigins.includes(new URL(transfer.url).origin))
                fail(
                  "PERMISSION_DENIED",
                  "File transfer origin is not allowed",
                );
              // Only the client uses this short-lived grant. No server-side fetch or host headers.
              return response;
            }
            if (!provider.bytes)
              fail("INVALID_RESPONSE", "Provider has no byte gateway");
            for (const [key, grant] of grants)
              if (grant.expires <= Date.now()) grants.delete(key);
            if (grants.size >= 4096)
              fail("RATE_LIMITED", "Too many active transfers");
            const token = randomUUID();
            grants.set(token, {
              owner: access.subjectId,
              base: params.knowledgeBaseId,
              method: method === "attachments.createUpload" ? "PUT" : "GET",
              token: transfer.token,
              expires,
            });
            value = {
              ...(value as
                KnowledgeAttachmentDownload | KnowledgeAttachmentUpload),
              transfer: { kind: "host", token, expiresAt: transfer.expiresAt },
            };
          }
          return parseKnowledgeResponse(method, {
            version: KNOWLEDGE_PROTOCOL_VERSION,
            ok: true,
            value,
          });
        } catch (error) {
          return {
            version: KNOWLEDGE_PROTOCOL_VERSION,
            ok: false,
            error: shutdown.signal.aborted
              ? { code: "UNAVAILABLE", message: "Knowledge service is closed" }
              : signal.aborted
                ? { code: "ABORTED", message: "Knowledge request aborted" }
                : error instanceof KnowledgeError
                  ? safeError(error)
                  : {
                      code: "TRANSPORT_ERROR",
                      message: "Provider request failed",
                    },
          };
        }
      },
    };
  }
  const transport = createTransport({ subjectId: "host" });
  let closing: Promise<void> | undefined;
  return Object.freeze({
    ...createTransportClient(transport),
    transferOrigins,
    transport,
    createTransport,
    createAttachmentGateway(
      context: KnowledgeAccess,
    ): KnowledgeAttachmentByteGateway {
      const bytes =
        provider.bytes ??
        fail("NOT_SUPPORTED", "Attachment transfers are unavailable");
      const access = view(context);
      const resolve = (key: string, method: "GET" | "PUT") => {
        const grant = grants.get(key);
        if (
          !grant ||
          grant.expires <= Date.now() ||
          grant.owner !== access.subjectId ||
          grant.method !== method ||
          (access.ids && !access.ids.includes(grant.base)) ||
          !access.methods.has(
            method === "GET"
              ? "attachments.createDownload"
              : "attachments.createUpload",
          )
        )
          return fail("PERMISSION_DENIED", "Invalid transfer grant");
        return grant.token;
      };
      return {
        async download(token, options) {
          return bytes.download(resolve(token, "GET"), {
            signal: combined(options?.signal),
          });
        },
        async upload(token, body, options) {
          await bytes.upload(resolve(token, "PUT"), body, {
            signal: combined(options?.signal),
          });
          grants.delete(token);
        },
      };
    },
    async close() {
      shutdown.abort();
      grants.clear();
      await (closing ??= provider.close?.() ?? Promise.resolve());
    },
  });
}
