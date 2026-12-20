import { invoke } from "@/transport";

export type ManagedSettings = { mode: "managed"; port: number; autoStart: boolean };
export type ExternalSettings = { mode: "external"; endpoint: string; token?: string };
export type KnowledgeSettings = { mode: "disabled" } | ManagedSettings | ExternalSettings;

export interface KnowledgeServiceStatus {
  defaultManagedPort: number;
  settings: { mode: "disabled" } | ManagedSettings | { mode: "external"; endpoint: string; hasToken: boolean };
  running: boolean;
  url?: string;
  sessionId?: string;
  error?: string;
}

export const readService = () => invoke<KnowledgeServiceStatus>("get_knowledge_service_status");
export const controlService = (action: "start" | "stop" | "restart") =>
  invoke<KnowledgeServiceStatus>(action + "_knowledge_service");
export const saveService = (input: KnowledgeSettings) =>
  invoke<KnowledgeServiceStatus>("save_knowledge_service_settings", { input });

// Credentials are fetched only when opening the corresponding session, never when rendering settings.
export const readConnection = (sessionId: string) =>
  invoke<{ endpoint: string; token?: string }>("get_knowledge_service_connection", { sessionId });

export function serviceAddress(value: string) {
  const url = URL.canParse(value) ? new URL(value) : undefined;
  if (
    !url ||
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["/", "/api/knowledge", "/api/knowledge/"].includes(url.pathname)
  ) {
    throw new Error("请填写 HTTP 或 HTTPS 服务根地址，访问令牌请单独填写。");
  }
  return url.origin;
}
