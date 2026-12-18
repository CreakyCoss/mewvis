import { join } from "node:path";
import type { ProviderContext, KnowledgeService } from "../../index.js";
import type { BuiltinConfig } from "./configuration.js";

/** All entry points share these defaults. Only load the chosen backend and parser. */
export async function open(
  config: BuiltinConfig,
  context: ProviderContext,
): Promise<KnowledgeService> {
  const { resources, fetch, credential } = context;
  if (config.mongodb) {
    const { createMongoKnowledgeService } = await import("./mongodb/index.js");
    return createMongoKnowledgeService(
      {
        kind: "mongodb",
        ...config.mongodb,
      },
      resources,
    );
  }
  const { directory, chunkSize, chunkOverlap, files, embedding } = config;
  const { fileParser, ...options } = resources;
  const { createSqliteKnowledgeService } = await import("./sqlite/index.js");
  return createSqliteKnowledgeService(
    {
      storage: { kind: "sqlite", directory },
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
      ...options,
      fetch,
      ...(credential ? { resolveCredential: credential } : {}),
      ...(files
        ? {
            fileParser:
              fileParser ??
              (await import("./parsing/index.js")).defaultFileParser,
          }
        : {}),
      chunking: {
        ...resources.chunking,
        ...(typeof chunkSize === "number" ? { maxCharacters: chunkSize } : {}),
        ...(typeof chunkOverlap === "number"
          ? { overlapCharacters: chunkOverlap }
          : {}),
      },
    },
  );
}
