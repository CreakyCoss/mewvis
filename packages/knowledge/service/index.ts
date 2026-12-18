export { createServiceSDK } from "./drivers.js";
export {
  createKnowledgeService,
  resolveKnowledgeConfiguration,
  type KnowledgeRuntimeConfiguration,
} from "./service.js";
export type {
  KnowledgeService,
  KnowledgeServiceOptions,
  KnowledgeAccess,
  KnowledgeFileParser,
  KnowledgeEmbeddingProvider,
} from "./types.js";
export type {
  KnowledgeAttachmentStorage,
  KnowledgeAttachmentStorageContext,
  KnowledgeAttachmentObjectInfo,
  KnowledgeAttachmentWrite,
  KnowledgeAttachmentObject,
  KnowledgeAttachmentTransferInput,
  KnowledgeAttachmentTransferProvider,
  KnowledgeAttachmentStorageFactory,
  KnowledgeAttachmentStorageFactoryContext,
} from "./providers/builtin/attachments/index.js";
export { createKnowledgeProviderService } from "./providers/adapter.js";
export {
  createKnowledgeSearchProvider,
  type KnowledgeSearchSource,
} from "./providers/search.js";
export type {
  KnowledgeFileIngestion,
  KnowledgeIngestionBatch,
  KnowledgeIngestionFile,
  KnowledgeIngestionJob,
} from "./providers/ingestion.js";
export {
  createKnowledgeAdapterRegistry,
  defaultKnowledgeAdapterRegistry,
  type KnowledgeAdapter,
  type KnowledgeAdapterRegistry,
  type KnowledgeAdapterContext,
} from "./registry.js";
