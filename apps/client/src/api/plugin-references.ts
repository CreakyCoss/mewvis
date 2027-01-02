import { invoke } from "@/transport";
import type { PluginReferenceOption, SearchPluginReferences } from "@mewvis/chat-contracts";

export const listPluginReferences = () => invoke<PluginReferenceOption[]>("list_plugin_references");
export const searchPluginReferences: SearchPluginReferences = (target, query) =>
  invoke("search_plugin_references", { input: { ...target, query } });
