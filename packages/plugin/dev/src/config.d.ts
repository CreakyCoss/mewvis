import type { AgentAccess } from "@mewvis/chat-contracts";
export type {
  AgentAccess,
  AgentAccessPath,
  AgentAccessBase,
} from "@mewvis/chat-contracts";

export type ApplicationPermission =
  | "network"
  | "application-data"
  | "application-workspaces"
  | "workspace-files"
  | "open-external"
  | "process"
  | "chat"
  | "chat-knowledge"
  | "appearance.read"
  | "embedded-views";
export type PluginCategory = "application" | "extension" | "service";
export interface ServiceDependency {
  service: string;
  major: number;
  methods: string[];
}
export interface PluginConfig {
  displayName: string;
  /** Used only to group plugins in management. A page requires app. */
  category?: PluginCategory;
  defaultEnabled?: boolean;
  permissions: ApplicationPermission[];
  agentAccess?: AgentAccess;
  app?: {
    entry?: string;
    title?: string;
    icon?: string;
    cover?: string;
    layout?: "workspace" | "fullscreen";
    immersive?: boolean;
  };
  entry?: string;
  /** Build snapshot tools for the distribution's trusted provider. Grants are host-owned. */
  projectBuilds?: { read: string; package: string };
  services?: string;
  references?: string;
  tools?: string;
  skills?: string;
  requires?: ServiceDependency[];
  optional?: ServiceDependency[];
  contributes?: import("@mewvis/plugin-sdk").ExtensionManifest;
}
export declare function defineConfig(config: PluginConfig): PluginConfig;
