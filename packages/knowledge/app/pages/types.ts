import type { KnowledgeConnection } from "@mewvis/knowledge-sdk";

export type KnowledgeView = "workspace" | "manage" | "tasks";
export interface WorkspaceProps {
  readonly client: KnowledgeConnection;
  readonly serviceLabel: string;
  readonly preferences?: Pick<Storage, "getItem" | "setItem">;
  readonly onUnauthenticated: () => void;
  readonly onConnectionSettings?: () => void;
}
