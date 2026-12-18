import type { KnowledgeAdapterRegistry } from "./registry.js";
import type {
  KnowledgeClient,
  KnowledgeMethod,
  KnowledgeTextDocument,
  KnowledgeTransport,
  KnowledgeAttachmentByteGateway,
} from "@mewvis/knowledge-sdk";

export interface KnowledgeEmbeddingProvider {
  /** Stable identity of the vector space, including model revision and input formatting, excluding credentials. */
  readonly signature: string;
  readonly dimensions?: number;
  embed(
    documents: readonly { readonly title: string; readonly text: string }[],
    context: {
      readonly purpose: "document" | "query";
      readonly signal: AbortSignal;
    },
  ): Promise<readonly (readonly number[])[]>;
}
export interface KnowledgeFileParser {
  readonly extensions: readonly string[];
  readonly maxBatchBytes: number;
  previewWarnings?(document: KnowledgeTextDocument): readonly string[];
  parse(
    fileName: string,
    bytes: Uint8Array,
    signal: AbortSignal,
  ): Promise<KnowledgeTextDocument>;
}
export interface KnowledgeServiceOptions {
  /** Named factories available only to trusted startup configuration. */
  readonly adapterRegistry?: KnowledgeAdapterRegistry;
  /** Optional built-in file ingestion, also used when resuming queued file jobs. */
  readonly fileParser?: KnowledgeFileParser;
  /** Trusted injection for tests or additional models. Mutually exclusive with configuration.embedding. */
  readonly embedding?: KnowledgeEmbeddingProvider;
  readonly resolveCredential?: (reference: string) => string | Promise<string>;
  readonly fetch?: typeof globalThis.fetch;
  readonly chunking?: {
    readonly maxCharacters?: number;
    readonly overlapCharacters?: number;
  };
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
}
/** Created by the trusted host, never decoded from business request params. */
export interface KnowledgeAccess {
  readonly subjectId: string;
  /** Omit for trusted access to all bases; [] grants no bases. */
  readonly knowledgeBaseIds?: readonly string[];
  readonly methods?: readonly KnowledgeMethod[];
}
export interface KnowledgeService extends KnowledgeClient {
  /** Trusted browser policy, never included in service.describe. */
  readonly transferOrigins?: readonly string[];
  readonly transport: KnowledgeTransport;
  createTransport(access: KnowledgeAccess): KnowledgeTransport;
  createAttachmentGateway(
    access: KnowledgeAccess,
  ): KnowledgeAttachmentByteGateway;
  /** Stops the worker, requeues interrupted work, and releases caller-owned database resources. */
  close(): Promise<void>;
}
export interface ServiceLimits {
  maxImportDocuments: number;
  maxDocumentCharacters: number;
  maxChunksPerBase: number;
  maxVectorSearchChunks: number;
  maxVectorSearchBytes: number;
}
export interface PendingJob {
  operation: "import" | "delete-documents" | "delete-base" | "reindex";
  embeddingSignature: string | null;
  documents?: readonly KnowledgeTextDocument[];
  files?: readonly {
    attachmentId: string;
    externalId?: string;
    replaceDocumentId?: string;
    revision?: string;
  }[];
  documentIds?: readonly string[];
  duplicatePolicy?: "reject" | "skip" | "replace";
  all?: boolean;
}
