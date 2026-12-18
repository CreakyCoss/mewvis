import {
  createKnowledgeSDK,
  Knowledge,
  type KnowledgeSDK,
  type KnowledgeProviderDescriptor,
  type KnowledgeDriver,
  type KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import { createKnowledgeService } from "./service.js";
import type { KnowledgeService, KnowledgeServiceOptions } from "./types.js";
import { defaultKnowledgeAdapterRegistry } from "./registry.js";

interface ServiceDriver extends KnowledgeProviderDescriptor {
  open(config: KnowledgeMetadata): Promise<KnowledgeService>;
}
const builtin: KnowledgeProviderDescriptor = {
  id: "builtin",
  name: "内置知识库",
  configSchema: {
    type: "object",
    additionalProperties: false,
    required: ["directory"],
    properties: {
      directory: { type: "string", title: "数据目录", minLength: 1 },
      chunkSize: {
        type: "integer",
        title: "分块大小",
        minimum: 1,
        maximum: 16384,
      },
      chunkOverlap: {
        type: "integer",
        title: "分块重叠长度",
        minimum: 0,
        maximum: 16383,
      },
    },
  },
};
const mock: KnowledgeProviderDescriptor = {
  id: "mock",
  name: "只读示例",
  configSchema: { type: "object", additionalProperties: false, properties: {} },
};

/** Browser-selected connections cannot open a local path, resolve an environment variable or load arbitrary code. */
export function serviceDrivers(
  options: KnowledgeServiceOptions = {},
  browser = false,
): ServiceDriver[] {
  const drivers: ServiceDriver[] = [
    {
      ...Knowledge.getProvider("mewvis"),
      open: ({ endpoint, token }) =>
        createKnowledgeService(
          {
            provider: "mewvis",
            endpoint: endpoint as string,
            ...(token ? { credentialRef: "session" } : {}),
          },
          { ...options, resolveCredential: () => token as string },
        ),
    },
    { ...mock, open: () => createKnowledgeService({ provider: "mock" }) },
  ];
  if (!browser)
    drivers.unshift({
      ...builtin,
      async open({ directory, chunkSize, chunkOverlap }) {
        const { openBuiltin } = await import("./providers/builtin/index.js");
        return (
          await openBuiltin(
            {
              provider: "builtin",
              storage: { kind: "sqlite", directory: directory as string },
            },
            {
              ...options,
              chunking: {
                ...options.chunking,
                ...(typeof chunkSize === "number"
                  ? { maxCharacters: chunkSize }
                  : {}),
                ...(typeof chunkOverlap === "number"
                  ? { overlapCharacters: chunkOverlap }
                  : {}),
              },
            },
          )
        ).service;
      },
    });
  const registry = options.adapterRegistry ?? defaultKnowledgeAdapterRegistry;
  for (const id of registry.ids) {
    const adapter = registry.get(id)!;
    if (!adapter.configSchema || (browser && !adapter.allowBrowserConnections))
      continue;
    drivers.push({
      id,
      name: adapter.name ?? id,
      configSchema: adapter.configSchema,
      open({ endpoint, apiKey, ...config }) {
        return createKnowledgeService(
          {
            provider: "adapter",
            adapter: id,
            ...(typeof endpoint === "string" ? { endpoint } : {}),
            ...(apiKey ? { credentialRef: "session" } : {}),
            options: config,
          },
          { ...options, resolveCredential: () => apiKey as string },
        );
      },
    });
  }
  return drivers;
}

export function bindDrivers(drivers: ServiceDriver[]): KnowledgeSDK {
  return createKnowledgeSDK(
    drivers.map(({ open, ...descriptor }): KnowledgeDriver => ({
      ...descriptor,
      async connect(config) {
        const service = await open(config);
        const gateway = () =>
          service.createAttachmentGateway({ subjectId: "host" });
        return {
          transport: service.transport,
          bytes: {
            upload: (...args) => gateway().upload(...args),
            download: (...args) => gateway().download(...args),
          },
          close: () => service.close(),
        };
      },
    })),
  );
}
/** Construct once at startup. Consumers receive only the SDK. */
export function createServiceSDK(
  options: KnowledgeServiceOptions = {},
): KnowledgeSDK {
  return bindDrivers(serviceDrivers(options));
}
