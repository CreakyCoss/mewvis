import { checkDirectory } from "./directory.js";
import { join } from "node:path";
import type { ProviderContext, KnowledgeService } from "../../index.js";
import type { BuiltinOptions } from "./options.js";
import type { BuiltinConfig } from "./configuration.js";

/** All entry points share these defaults. Only load the chosen backend and parser. */
export async function open(
  config: BuiltinConfig,
  { fetch, credential }: ProviderContext,
  options: BuiltinOptions,
): Promise<KnowledgeService> {
  if (config.mongodb) {
    const { createMongoKnowledgeService } = await import("./mongodb/index.js");
    return createMongoKnowledgeService({
      kind: "mongodb",
      ...config.mongodb,
    });
  }
  const {
    directory,
    files,
    embedding,
    chunkSize,
    chunkOverlap,
    limits,
    attachments,
  } = config;
  await checkDirectory(directory);
  const { fileParser, ...settings } = options;
  const { createSqliteKnowledgeService } = await import("./sqlite/index.js");
  return createSqliteKnowledgeService(
    {
      storage: { kind: "sqlite", directory },
      ...(chunkSize !== undefined ? { chunkSize } : {}),
      ...(chunkOverlap !== undefined ? { chunkOverlap } : {}),
      ...(limits ? { limits } : {}),
      ...(attachments ? { attachments } : {}),
      ...(embedding ? { embedding } : {}),
      ...(files
        ? {
            attachmentStorage: config.attachmentStorage ?? {
              kind: "local",
              storageId: "standalone-originals",
              directory: join(directory, "originals"),
            },
          }
        : {}),
    },
    {
      ...settings,
      fetch,
      ...(credential ? { credential } : {}),
      ...(files
        ? {
            fileParser:
              fileParser ??
              (await import("./parsing/index.js")).defaultFileParser,
          }
        : {}),
    },
  );
}
