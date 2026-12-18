import type {
  KnowledgeConnection,
  KnowledgeAttachmentReference,
} from "@mewvis/knowledge-sdk";

export type KnowledgeView = "workspace" | "manage" | "tasks";
export interface WorkspaceProps {
  readonly client: KnowledgeConnection;
  readonly serviceLabel: string;
  readonly preferences?: Pick<Storage, "getItem" | "setItem">;
  readonly onUnauthenticated: () => void;
  readonly onConnectionSettings?: () => void;
  readonly onDownloadAttachment: (
    reference: KnowledgeAttachmentReference,
  ) => Promise<void>;
  readonly onOpenAttachment: (
    reference: KnowledgeAttachmentReference,
  ) => Promise<void>;
}
