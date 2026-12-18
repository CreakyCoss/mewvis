import {
  validateProviderConfig,
  type KnowledgeConnectionOptions,
  type KnowledgeDriver,
  type KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import * as s from "@mewvis/knowledge-sdk/validation";
import type {
  ProviderRegistry,
  ServiceProvider,
  KnowledgeServiceOptions,
} from "../index.js";
import { fail } from "../util.js";
import { defineProvider } from "./definition.js";
import { openProvider } from "./runtime.js";
import { parseKnowledgeTransferOrigins } from "./transfer.js";
import builtin from "./builtin/index.js";
import mewvis from "./mewvis/index.js";
import mock from "./mock/index.js";
import httpSearch from "./http-search/index.js";
import weknora from "./weknora/index.js";

// 新增默认实现只在这里注册，连接时才加载其 service.js。
export const registry = createProviderRegistry([
  builtin,
  mewvis,
  mock,
  httpSearch,
  weknora,
]);

/** Trusted startup may bind a secret by reference and allow exact direct-transfer origins. */
function deployment(
  provider: ServiceProvider,
  config: KnowledgeMetadata,
  directory?: string,
): KnowledgeMetadata {
  const { credentialRef, transferOrigins, ...settings } = config;
  const field = provider.credentialField;
  let schema = provider.configSchema;
  if (credentialRef !== undefined) {
    if (!field || Object.hasOwn(settings, field))
      return fail(
        "INVALID_ARGUMENT",
        "Unexpected or conflicting credential reference",
      );
    s.text.check(credentialRef, "credentialRef", "INVALID_ARGUMENT");
    schema = {
      ...schema,
      required: schema.required?.filter((name) => name !== field) ?? [],
    };
  }
  if (transferOrigins !== undefined && !provider.allowTransferOrigins)
    fail("INVALID_ARGUMENT", "Unexpected transfer origins");
  const parsed = provider.parseDeployment
    ? provider.parseDeployment(settings, directory)
    : validateProviderConfig(schema, settings);
  return s.freeze({
    ...parsed,
    ...(credentialRef !== undefined ? { credentialRef } : {}),
    ...(transferOrigins !== undefined
      ? { transferOrigins: parseKnowledgeTransferOrigins(transferOrigins) }
      : {}),
  });
}

export function createProviderRegistry(
  providers: readonly ServiceProvider[],
): ProviderRegistry {
  const entries = new Map<string, ServiceProvider>();
  for (const input of providers) {
    const provider = defineProvider(input);
    if (entries.has(provider.id))
      fail("CONFLICT", "Duplicate knowledge provider registration");
    entries.set(provider.id, provider);
  }
  // Only reuse immutable snapshots parsed by this registry, e.g. from a configuration file.
  const snapshots = new WeakSet<KnowledgeConnectionOptions>();
  function parse(
    input: unknown,
    directory?: string,
  ): KnowledgeConnectionOptions {
    const value = s.copyJson(input, "INVALID_ARGUMENT");
    s.object({ provider: s.text, config: s.metadata }).check(
      value,
      "connection",
      "INVALID_ARGUMENT",
    );
    const { provider, config } = value as KnowledgeConnectionOptions;
    const entry = entries.get(provider);
    if (!entry)
      return fail("NOT_SUPPORTED", "Knowledge provider is not registered");
    const connection = Object.freeze({
      provider,
      config: deployment(entry, config, directory),
    });
    snapshots.add(connection);
    return connection;
  }
  const result: ProviderRegistry = {
    ids: Object.freeze([...entries.keys()]),
    get: (id) => entries.get(id),
    with: (...extra) => createProviderRegistry([...entries.values(), ...extra]),
    parse,
    async create(connection, options = {}) {
      const { provider, config } = snapshots.has(connection)
        ? connection
        : parse(connection);
      const entry = entries.get(provider)!;
      const { credentialRef, transferOrigins, ...settings } = config;
      const reference =
        typeof credentialRef === "string"
          ? credentialRef
          : entry.credentialReference?.(settings);
      return openProvider(entry, settings, options, {
        ...(reference ? { reference } : {}),
        ...(transferOrigins
          ? { transferOrigins: transferOrigins as readonly string[] }
          : {}),
      });
    },
    drivers(options: KnowledgeServiceOptions = {}) {
      return Array.from(entries.values(), (provider): KnowledgeDriver => ({
        id: provider.id,
        name: provider.name,
        configSchema: provider.configSchema,
        ...(provider.description ? { description: provider.description } : {}),
        async connect(config) {
          const service = await openProvider(provider, config, options);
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
      }));
    },
  };
  return Object.freeze(result);
}
