import { invoke } from "@/transport";
import type { AgentAccess } from "@mewvis/chat-contracts";
import type { MewvisToolRisk } from "@mewvis/plugin-sdk";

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

export type ApplicationUiTool = {
  risk?: MewvisToolRisk;
  name: string;
  description: string;
  parameters: {
    type?: string;
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
};

export type ApplicationUiApplication = {
  id: string;
  name: string;
  icon?: string | null;
  cover?: string | null;
  version: string;
  description: string;
  source: "bundled" | "installed" | "instance";
  tools: ApplicationUiTool[];
  error: string | null;
  ui: { kind: "sandbox"; title?: string; layout?: "workspace" | "fullscreen"; immersive?: boolean } | null;
  uiError: string | null;
  permissions: ApplicationPermission[];
  agentAccess?: AgentAccess | null;
};

export type ApplicationUiToolResult = {
  value: unknown;
  content: unknown[];
  meta: unknown;
};

export type ApplicationUiDocument = {
  script: string;
  style: string;
  /** Private to the parent frame. Never serialize into the sandbox. */
  serviceConnection?: string;
};

export const getApplicationRuntime = (applicationId: string) =>
  invoke<ApplicationUiApplication>("get_application_runtime", { input: { applicationId } });

export async function getApplicationIcon(applicationId: string) {
  return invoke<string | null>("get_application_icon", { input: { applicationId } });
}

export async function getApplicationCover(applicationId: string) {
  return invoke<string | null>("get_application_cover", { input: { applicationId } });
}

export async function executeApplicationUiTool(applicationId: string, toolName: string, args: unknown = {}) {
  return invoke<ApplicationUiToolResult>("execute_application_ui_tool", {
    input: { applicationId, toolName, arguments: args },
  });
}

export async function getApplicationUiDocument(applicationId: string, connectServices = false) {
  return invoke<ApplicationUiDocument>("get_application_ui_document", {
    input: { applicationId, connectServices },
  });
}
