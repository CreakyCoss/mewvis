import { join } from "node:path";
import type { KnowledgeProviderConfiguration } from "../../configuration.js";
import {
  createKnowledgeService,
  type KnowledgeServiceOptions,
} from "../../index.js";

/** Only the built-in deployment has a default originals directory and local parser. */
export async function openBuiltin(
  config: Extract<KnowledgeProviderConfiguration, { provider: "builtin" }>,
  options?: KnowledgeServiceOptions,
) {
  if (config.storage.kind !== "sqlite")
    return {
      service: await createKnowledgeService(config, options),
      delegated: false,
    };
  const attachmentStorage = config.attachmentStorage ?? {
    kind: "local" as const,
    storageId: "standalone-originals",
    directory: join(config.storage.directory, "originals"),
  };
  const parser =
    options?.fileParser ??
    (await import("./parsing/index.js")).defaultFileParser;
  const service = await createKnowledgeService(
    { ...config, attachmentStorage },
    { ...options, fileParser: parser },
  );

  return { service, delegated: false };
}
