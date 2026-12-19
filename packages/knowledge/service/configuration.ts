import type { KnowledgeProviderConfig } from "@mewvis/knowledge-sdk";
import type { ProviderRegistry } from "./index.js";
import { registry } from "./providers/registry.js";

export { parseKnowledgeTransferOrigins } from "./providers/transfer.js";

/** 仅校验配置，不加载实现或获取凭据。 */
export function parseKnowledgeProviderConfiguration(
  input: unknown,
  providers: ProviderRegistry = registry,
): KnowledgeProviderConfig {
  return providers.parse(input);
}
