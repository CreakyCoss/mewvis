/** Host-only bootstrap configuration. Never send these objects through an application business transport. */
import { resolve } from "node:path";
import { fail } from "../../util.js";
import {
  validateProviderConfig,
  type ConfigurationSchema,
  type KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import * as s from "@mewvis/knowledge-sdk/validation";

export interface KnowledgeSqliteBackend {
  readonly kind: "sqlite";
  /** Caller-owned data directory. No implicit home directory, host database or memory fallback. */
  readonly directory: string;
}
export interface KnowledgeMongodbBackend {
  readonly kind: "mongodb";
  /** Credential-free mongodb:// or mongodb+srv:// URI. The adapter validates driver-specific options. */
  readonly uri: string;
  readonly database: string;
  readonly credentialRef?: string;
}
export interface KnowledgeEmbeddingConfiguration {
  readonly provider: string;
  readonly endpoint: string;
  readonly model: string;
  readonly dimensions?: number;
  readonly credentialRef?: string;
  /** Query/document input formats and provider parameters are adapter-owned. */
  readonly options?: KnowledgeMetadata;
}

export interface KnowledgeLocalAttachmentStorage {
  readonly kind: "local";
  /** Stable binding for persisted attachment records; changing the location requires an explicit move. */
  readonly storageId: string;
  /** Caller-owned original-file directory, independent of the metadata database directory. */
  readonly directory: string;
}
export interface KnowledgeObjectAttachmentStorage {
  readonly kind: "object-storage";
  readonly storageId: string;
  /** Adapter ID, e.g. "aliyun-oss" or "s3-compatible"; this is not a claim that a driver is bundled. */
  readonly provider: string;
  readonly bucket: string;
  readonly endpoint?: string;
  readonly region?: string;
  readonly prefix?: string;
  readonly credentialRef?: string;
  readonly options?: KnowledgeMetadata;
}
export interface KnowledgeCustomAttachmentStorage {
  readonly kind: "custom";
  readonly storageId: string;
  readonly provider: string;
  readonly credentialRef?: string;
  /** Non-secret adapter configuration; credentials are resolved by the caller. */
  readonly options?: KnowledgeMetadata;
}
/** An explicit original-file storage binding overrides the default local directory. */
export type KnowledgeAttachmentStorageConfiguration =
  | KnowledgeLocalAttachmentStorage
  | KnowledgeObjectAttachmentStorage
  | KnowledgeCustomAttachmentStorage;

const opt = s.optional;
const endpoint = s.refine(s.text, (value) => {
  try {
    const url = new URL(value);
    return (
      ["http:", "https:"].includes(url.protocol) &&
      !url.username &&
      !url.password &&
      !url.hash
    );
  } catch {
    return false;
  }
});

const mongodb = s.object({
  database: s.text,
  credentialRef: opt(s.text),
  uri: s.refine(
    s.text,
    (value) =>
      /^mongodb(?:\+srv)?:\/\/[^\s/]+(?:\/[^\s]*)?$/.test(value) &&
      !value.split("://")[1]?.split("/")[0]?.includes("@") &&
      !value.includes("#"),
  ),
});
const embedding = s.object({
  provider: s.text,
  endpoint,
  model: s.text,
  dimensions: opt(s.positive),
  credentialRef: opt(s.text),
  options: opt(s.metadata),
});
const attachmentStorage = s.union(
  s.object({
    kind: s.literal("local"),
    storageId: s.text,
    directory: s.text,
  }),
  s.object({
    kind: s.literal("object-storage"),
    storageId: s.text,
    provider: s.text,
    bucket: s.text,
    endpoint: opt(endpoint),
    region: opt(s.text),
    prefix: opt(s.string),
    credentialRef: opt(s.text),
    options: opt(s.metadata),
  }),
  s.object({
    kind: s.literal("custom"),
    storageId: s.text,
    provider: s.text,
    credentialRef: opt(s.text),
    options: opt(s.metadata),
  }),
);

/** Validates configuration only; resolving adapters/credentials and opening storage belong to the service runtime. */
export function parseKnowledgeAttachmentStorageConfiguration(
  value: unknown,
): KnowledgeAttachmentStorageConfiguration {
  const config = s.copyJson(value, "INVALID_ARGUMENT");
  attachmentStorage.check(config, "attachmentStorage", "INVALID_ARGUMENT");
  return s.freeze(config) as KnowledgeAttachmentStorageConfiguration;
}

/** After schema validation, only the SQLite variant has a directory. */
export type BuiltinConfig = KnowledgeMetadata & {
  readonly files: boolean;
  readonly chunkSize?: number;
  readonly chunkOverlap?: number;
  readonly limits?: {
    readonly maxImportDocuments?: number;
    readonly maxDocumentCharacters?: number;
    readonly maxChunksPerBase?: number;
    readonly maxVectorSearchChunks?: number;
    readonly maxVectorSearchBytes?: number;
  };
  readonly attachments?: {
    readonly maxBytes?: number;
    readonly uploadExpiryMs?: number;
    readonly unreferencedRetentionMs?: number;
  };
  readonly embedding?: KnowledgeEmbeddingConfiguration;
  readonly attachmentStorage?: KnowledgeAttachmentStorageConfiguration;
} & (
    | { readonly directory: string; readonly mongodb?: never }
    | {
        readonly mongodb: Omit<KnowledgeMongodbBackend, "kind">;
        readonly directory?: never;
      }
  );

/** Extra service-owned options never appear in the browser or SDK form schema. */
export function parseBuiltin(
  schema: ConfigurationSchema,
  config: KnowledgeMetadata,
  directory?: string,
): KnowledgeMetadata {
  const {
    embedding: model,
    attachmentStorage: storage,
    mongodb: backend,
    ...rest
  } = config;
  if (backend !== undefined) {
    if (rest.directory !== undefined)
      fail("INVALID_ARGUMENT", "Choose one data backend");
    mongodb.check(backend, "mongodb", "INVALID_ARGUMENT");
  }
  const parsed = {
    ...validateProviderConfig(
      backend === undefined ? schema : { ...schema, required: [] },
      rest,
    ),
  };
  if (backend !== undefined) parsed.mongodb = backend;
  if (directory && typeof parsed.directory === "string")
    parsed.directory = resolve(directory, parsed.directory);
  if (model !== undefined) {
    embedding.check(model, "embedding", "INVALID_ARGUMENT");
    parsed.embedding = model;
  }
  if (storage !== undefined) {
    if (parsed.files === false)
      fail("INVALID_ARGUMENT", "Attachment storage requires file support");
    const attachments = parseKnowledgeAttachmentStorageConfiguration(storage);
    parsed.attachmentStorage =
      directory && attachments.kind === "local"
        ? {
            ...attachments,
            directory: resolve(directory, attachments.directory),
          }
        : storage;
  }
  return parsed;
}
