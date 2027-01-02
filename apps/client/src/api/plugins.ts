import { invokeNode } from "@/transport/http";
import { getConnectionState, listenNode, observeConnection } from "@/transport/events";
import type { ApplicationCapability } from "./applications/capabilities";
import type { ApplicationPermission } from "./applications";
import type { AgentAccess } from "@mewvis/chat-contracts";

export type PluginSchema = Record<string, unknown> & {
  properties?: Record<string, PluginSchema>;
  required?: string[];
  type?: string;
  title?: string;
  description?: string;
  enum?: unknown[];
  default?: unknown;
};

/** Static metadata shared by the launcher and plugin management. No runtime activation. */
export type Plugin = {
  id: string;
  name: string;
  icon?: string | null;
  cover?: string | null;
  version: string;
  description: string;
  category: "application" | "extension" | "service";
  source: "bundled" | "installed";
  path: string;
  workspaceId?: string;
  trust?: "system" | "reviewed" | "unreviewed";
  enabled: boolean;
  hasPage: boolean;
  permissions: ApplicationPermission[];
  agentAccess?: AgentAccess | null;
  moduleId?: string;
  modules: string[];
  capabilities: string[];
  services: ApplicationCapability[];
  references?: { id: string; label: string }[];
  requires?: PluginDependency[];
  optional?: PluginDependency[];
  config: Record<string, unknown>;
  configSchema: PluginSchema | null;
  error: string | null;
};
type PluginDependency = { service: string; major: number; methods: string[] };
export type PluginReview = Pick<
  Plugin,
  | "id"
  | "name"
  | "version"
  | "permissions"
  | "services"
  | "modules"
  | "references"
  | "requires"
  | "optional"
  | "capabilities"
> & { review: string };
export type PluginPatch = { enabled?: boolean; config?: Record<string, unknown> };
export const listPlugins = () => invokeNode<Plugin[]>("list_plugins", { input: {} });
export const inspectPlugin = (sourcePath: string) =>
  invokeNode<PluginReview>("inspect_plugin", { input: { sourcePath } });
export const installPlugin = (sourcePath: string, review: string) =>
  invokeNode<Plugin>("install_plugin", { input: { sourcePath, enabled: true, review } });
export const configurePlugin = (id: string, patch: PluginPatch) =>
  invokeNode<Plugin>("configure_plugin", { input: { id, ...patch } });
export const removePlugin = (id: string) =>
  invokeNode<{ id: string; path: string }>("remove_plugin", { input: { id } });

export async function subscribePluginChanges(changed: () => void) {
  const stop = await listenNode("plugins_changed", changed);
  // WebKit closes the stream before pagehide. Refresh only on reconnect.
  const disconnect = observeConnection(() => {
    const state = getConnectionState();
    if (state === "connected" || state === "reload-required") changed();
  });
  return () => {
    disconnect();
    stop();
  };
}
