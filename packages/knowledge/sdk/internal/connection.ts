import type {
  KnowledgeProvider,
  KnowledgeProviderDescriptor,
  KnowledgeDriver,
  KnowledgeConnectionOptions,
} from "../provider.js";
import type {
  KnowledgeClientOptions,
  KnowledgeConnection,
  KnowledgeSDK,
} from "../index.js";
import type { KnowledgeTransport, KnowledgeMetadata } from "../contracts.js";
import { KnowledgeError } from "../errors.js";
import { copyJson, freeze, isRecord } from "./validation.js";
import { checkSchema, validate } from "./schema.js";
import { createTransportClient } from "./client.js";
import { createFileActions } from "./files.js";
import {
  createKnowledgeHttpTransport,
  type KnowledgeHttpTransportOptions,
} from "./http.js";

export function createHttpProvider(
  options: KnowledgeHttpTransportOptions,
): KnowledgeProvider {
  const transport = createKnowledgeHttpTransport(options);
  const files = new URL(options.endpoint);
  files.pathname = files.pathname.replace(/\/$/, "") + "/files";
  return {
    transport,
    async transfer(token, body, signal) {
      const headers = new Headers(
        typeof options.headers === "function"
          ? await options.headers()
          : options.headers,
      );
      headers.set("x-knowledge-transfer", token);
      if (body)
        headers.set("content-type", body.type || "application/octet-stream");
      const response = await (options.fetch ?? fetch)(files, {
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
    },
  };
}

export function createKnowledgeConnection(
  provider: KnowledgeProvider,
  options?: KnowledgeClientOptions,
): KnowledgeConnection {
  if (typeof provider?.transport?.request !== "function")
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message: "Invalid knowledge transport",
    });
  const shutdown = new AbortController();
  const transport: KnowledgeTransport = {
    version: provider.transport.version,
    request(input, opts) {
      if (shutdown.signal.aborted)
        throw new KnowledgeError({
          code: "UNAVAILABLE",
          message: "Connection closed",
        });
      return provider.transport.request(input, {
        signal: opts?.signal
          ? AbortSignal.any([shutdown.signal, opts.signal])
          : shutdown.signal,
      });
    },
  };
  const client = createTransportClient(transport, options);
  const files = createFileActions(
    client,
    provider,
    shutdown.signal,
    options?.timeoutMs,
  );
  let closing: Promise<void> | undefined;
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
    close() {
      shutdown.abort();
      return (closing ??= Promise.resolve().then(() => provider.close?.()));
    },
  });
}

const remote: KnowledgeDriver = {
  id: "mewvis",
  name: "标准知识库服务",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["endpoint"],
    properties: {
      endpoint: { type: "string", title: "服务地址", format: "uri" },
      token: {
        type: "string",
        title: "访问令牌",
        writeOnly: true,
        minLength: 1,
      },
    },
  },

  connect(config) {
    const { endpoint, token } = config;
    return createHttpProvider({
      endpoint: endpoint as string,
      ...(token ? { headers: { authorization: "Bearer " + token } } : {}),
    });
  },
};

/** Factories and credentials stay in the environment that instantiated this SDK. */
export function createKnowledgeSDK(
  drivers: readonly KnowledgeDriver[],
): KnowledgeSDK {
  const entries = new Map<
    string,
    {
      descriptor: KnowledgeProviderDescriptor;
      open: (
        config: KnowledgeMetadata,
      ) => Promise<KnowledgeProvider> | KnowledgeProvider;
    }
  >();
  for (const driver of drivers) {
    const { id, name, description, configSchema } = driver;
    if (
      typeof id !== "string" ||
      typeof name !== "string" ||
      !/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(id) ||
      !name?.trim() ||
      typeof driver.connect !== "function" ||
      configSchema?.type !== "object"
    )
      throw new KnowledgeError({
        code: "INVALID_ARGUMENT",
        message: "Invalid knowledge provider",
      });
    if (entries.has(id))
      throw new KnowledgeError({
        code: "CONFLICT",
        message: "Duplicate knowledge provider",
      });
    const descriptor = freeze(
      copyJson(
        { id, name, configSchema, ...(description ? { description } : {}) },
        "INVALID_ARGUMENT",
      ),
    ) as KnowledgeProviderDescriptor;
    checkSchema(descriptor.configSchema);
    entries.set(id, { descriptor, open: driver.connect.bind(driver) });
  }
  function find(id: string) {
    const item = entries.get(id);
    if (!item)
      throw new KnowledgeError({
        code: "NOT_SUPPORTED",
        message: "Knowledge provider is unavailable",
      });
    return item;
  }
  function validateConfig(options: KnowledgeConnectionOptions) {
    if (
      !isRecord(options) ||
      typeof options.provider !== "string" ||
      !Object.hasOwn(options, "provider") ||
      !Object.hasOwn(options, "config") ||
      Object.keys(options).some((k) => k !== "provider" && k !== "config")
    )
      throw new KnowledgeError({
        code: "INVALID_ARGUMENT",
        message: "Expected provider and config",
      });
    return validate(
      find(options.provider).descriptor.configSchema,
      options.config,
    );
  }
  async function connect(
    options: KnowledgeConnectionOptions,
    defaults?: KnowledgeClientOptions,
  ) {
    const config = validateConfig(options);
    const implementation = await find(options.provider).open(config);
    try {
      return createKnowledgeConnection(implementation, defaults);
    } catch (error) {
      await implementation?.close?.();
      throw error;
    }
  }
  return Object.freeze({
    listProviders: () =>
      Object.freeze([...entries.values()].map((x) => x.descriptor)),
    getProvider: (id: string) => find(id).descriptor,
    validateConfig,
    connect,
    async testConnection(input: KnowledgeConnectionOptions) {
      const connection = await connect(input, { timeoutMs: 8000 });
      try {
        await connection.service.describe();
        return await connection.service.probe();
      } finally {
        await connection.close();
      }
    },
  });
}

export const Knowledge = createKnowledgeSDK([remote]);
