/** Host-only bootstrap configuration. Never send these objects through an application business transport. */
import type { KnowledgeMetadata } from "@mewvis/knowledge-sdk";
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
/** Original bytes and metadata storage are independently selected by the caller. No implicit local fallback. */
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
const sqlite = s.object({ kind: s.literal("sqlite"), directory: s.text });
const mongodb = s.object({
  kind: s.literal("mongodb"),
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

/** Data-only selection of a factory registered by the trusted host. */
export interface KnowledgeAdapterConfiguration {
  readonly provider: "adapter";
  readonly adapter: string;
  readonly transferOrigins?: readonly string[];
  /** Optional for in-process implementations. */
  readonly endpoint?: string;
  readonly credentialRef?: string;
  /** Non-secret, adapter-specific JSON. */
  readonly options?: KnowledgeMetadata;
}

export function isKnowledgeAdapterId(id: unknown): id is string {
  return (
    typeof id === "string" &&
    id.length <= 64 &&
    /^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(id) &&
    !/^mewvis-v[0-9]+$/.test(id) &&
    !["builtin", "custom", "mock", "mewvis", "adapter"].includes(id)
  );
}

/** Exact origins for direct, short-lived transfers. Used in CSP as well as the service. */
const transferOrigins = s.array(
  s.refine(s.text, (value) => {
    try {
      const url = new URL(value);
      return (
        value === url.origin &&
        /^[a-z0-9.\-:\[\]]+$/.test(url.host) &&
        (url.protocol === "https:" ||
          (url.protocol === "http:" &&
            ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)))
      );
    } catch {
      return false;
    }
  }),
  0,
  true,
);

export function parseKnowledgeTransferOrigins(
  value: unknown,
): readonly string[] {
  const origins = s.copyJson(value, "INVALID_ARGUMENT");
  transferOrigins.check(origins, "transferOrigins", "INVALID_ARGUMENT");
  return s.freeze(origins) as readonly string[];
}

const adapter = s.object({
  provider: s.literal("adapter"),
  adapter: s.refine(s.text, isKnowledgeAdapterId),
  transferOrigins: opt(transferOrigins),
  endpoint: opt(s.refine(endpoint, (value) => !/[?#]/.test(value))),
  credentialRef: opt(s.text),
  options: opt(s.metadata),
});

/** Deployment choice is independent of the built-in provider's storage. */
export type KnowledgeProviderConfiguration =
  | KnowledgeAdapterConfiguration
  | {
      readonly provider: "builtin";
      readonly storage: KnowledgeSqliteBackend | KnowledgeMongodbBackend;
      readonly embedding?: KnowledgeEmbeddingConfiguration;
      readonly attachmentStorage?: KnowledgeAttachmentStorageConfiguration;
    }
  | {
      readonly provider: "mewvis";
      readonly transferOrigins?: readonly string[];
      readonly endpoint: string;
      readonly credentialRef?: string;
    }
  | { readonly provider: "mock" };

export function parseKnowledgeProviderConfiguration(
  value: unknown,
): KnowledgeProviderConfiguration {
  const config = s.copyJson(value, "INVALID_ARGUMENT");
  s.union(
    adapter,
    s.object({
      provider: s.literal("builtin"),
      storage: s.union(sqlite, mongodb),
      embedding: opt(embedding),
      attachmentStorage: opt(attachmentStorage),
    }),
    s.object({
      provider: s.literal("mewvis"),
      transferOrigins: opt(transferOrigins),
      endpoint,
      credentialRef: opt(s.text),
    }),
    s.object({ provider: s.literal("mock") }),
  ).check(config, "configuration", "INVALID_ARGUMENT");
  return s.freeze(config) as KnowledgeProviderConfiguration;
}
