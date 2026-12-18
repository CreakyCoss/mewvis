import type { KnowledgeProvider } from "@mewvis/knowledge-sdk";
import {
  parseKnowledgeProviderConfiguration,
  type KnowledgeProviderConfiguration,
} from "./configuration.js";
import type { KnowledgeService, KnowledgeServiceOptions } from "./types.js";
import { createKnowledgeProviderService } from "./providers/adapter.js";
import { fail } from "./util.js";

/** Only trusted code can supply an implementation. The service's deployment configuration stays data-only. */
export type KnowledgeRuntimeConfiguration =
  | KnowledgeProviderConfiguration
  | {
      readonly provider: "custom";
      readonly implementation: KnowledgeProvider;
      readonly transferOrigins?: readonly string[];
    };

export function resolveKnowledgeConfiguration(
  configuration: KnowledgeRuntimeConfiguration,
) {
  if (
    configuration &&
    typeof configuration === "object" &&
    "provider" in configuration &&
    configuration.provider === "custom"
  ) {
    if (
      Object.keys(configuration).some(
        (key) =>
          key !== "provider" &&
          key !== "implementation" &&
          key !== "transferOrigins",
      )
    )
      fail(
        "INVALID_ARGUMENT",
        "Custom knowledge services cannot mix configuration types",
      );
    return configuration;
  }
  return parseKnowledgeProviderConfiguration(configuration);
}

/** Select deployment before opening any local database or loading the built-in implementation. */
export async function createKnowledgeService(
  configuration: KnowledgeRuntimeConfiguration,
  options: KnowledgeServiceOptions = {},
): Promise<KnowledgeService> {
  const config = resolveKnowledgeConfiguration(configuration);
  if (config.provider === "custom")
    return createKnowledgeProviderService(
      config.implementation,
      config.transferOrigins,
    );
  if (config.provider === "adapter")
    return (await import("./registry.js")).openKnowledgeAdapter(
      config,
      options,
    );
  if (config.provider === "mock")
    return (
      await import("./providers/mock/index.js")
    ).createMockKnowledgeService();
  if (config.provider === "mewvis")
    return (
      await import("./providers/remote/index.js")
    ).createRemoteKnowledgeService(config, options);
  const { storage } = config;
  if (storage.kind === "mongodb")
    return (
      await import("./providers/builtin/mongodb/index.js")
    ).createMongoKnowledgeService(config, options);
  return (
    await import("./providers/builtin/sqlite/index.js")
  ).createSqliteKnowledgeService({ ...config, storage }, options);
}
