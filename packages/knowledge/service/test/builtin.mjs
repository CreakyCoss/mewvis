import {
  createProviderRegistry,
  createKnowledgeService,
} from "@mewvis/knowledge-service";
import { createBuiltinProvider } from "../dist/providers/builtin/index.js";

export function builtinRegistry(options) {
  return createProviderRegistry([createBuiltinProvider(options)]);
}

export function openBuiltin(config, options) {
  return createKnowledgeService(
    { provider: "builtin", config },
    { registry: builtinRegistry(options) },
  );
}
