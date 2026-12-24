import type { KnowledgeConnection } from "@mewvis/knowledge-sdk";

export type KnowledgeView = "workspace" | "tasks";
export interface WorkspaceProps {
  readonly client: KnowledgeConnection;
  readonly serviceLabel: string;
  readonly connectionId: string;
  readonly initialBaseId?: string | undefined;
  readonly discover?: boolean;
  readonly importOnOpen?: boolean;
  readonly onCatalogChange?: () => void;
  readonly onConnectionSettings?: () => void;
}
