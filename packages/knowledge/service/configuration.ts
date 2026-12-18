import type { KnowledgeConnectionOptions } from "@mewvis/knowledge-sdk";
import type { ProviderRegistry } from "./index.js";
import { registry } from "./providers/registry.js";

export { parseKnowledgeTransferOrigins } from "./providers/transfer.js";
export { parseKnowledgeAttachmentStorageConfiguration } from "./providers/builtin/configuration.js";
export type {
  KnowledgeAttachmentStorageConfiguration,
  KnowledgeLocalAttachmentStorage,
  KnowledgeObjectAttachmentStorage,
  KnowledgeCustomAttachmentStorage,
  KnowledgeEmbeddingConfiguration,
} from "./providers/builtin/configuration.js";

/** 仅校验配置，不加载实现或获取凭据。 */
export function parseKnowledgeProviderConfiguration(
  input: unknown,
  providers: ProviderRegistry = registry,
): KnowledgeConnectionOptions {
  return providers.parse(input);
}
