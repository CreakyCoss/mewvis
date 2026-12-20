import type { KnowledgeConnection } from "@mewvis/knowledge-sdk";

export type KnowledgeView = "workspace" | "manage" | "tasks" | "search";
export interface WorkspaceProps {
  readonly client: KnowledgeConnection;
  readonly serviceLabel: string;
  readonly onConnectionSettings?: () => void;
}
