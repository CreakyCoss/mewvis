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
  | "embedded-views";
export interface ApplicationConfig {
  displayName: string;
  /** Optional package-local SVG, PNG, WebP or JPEG icon (./ path, at most 256 KiB). */
  icon?: string;
  /** Optional package-local gallery image, approximately 1.9:1 (./ path, at most 1 MiB). */
  cover?: string;
  permissions: ApplicationPermission[];
  /** Hard ceiling for Agent operations. Omitted capabilities are denied, including in full mode. */
  agentAccess?: AgentAccess;
  defaultEnabled?: boolean;
  /** Defaults to ./main/App.tsx. false creates a host-only application. */
  ui?:
    | false
    | {
        entry?: string;
        title?: string;
        /** Defaults to fullscreen. Use workspace to retain host sidebars. */
        layout?: "workspace" | "fullscreen";
        /** Opt into content beneath the transparent host title bar while fullscreen. Defaults to false. */
        immersive?: boolean;
      };
  /** Default arrays, or a full SDK application entry that can capture the application context. */
  host?: {
    entry?: string;
    tools?: string;
    skills?: string;
  };
}
export declare function defineConfig(
  config: ApplicationConfig,
): ApplicationConfig;
