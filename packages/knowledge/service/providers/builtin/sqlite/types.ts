import type { KnowledgeTextDocument } from "@mewvis/knowledge-sdk";

export interface ServiceLimits {
  maxImportDocuments: number;
  maxDocumentCharacters: number;
  maxChunksPerBase: number;
  maxVectorSearchChunks: number;
  maxVectorSearchBytes: number;
}
export interface PendingJob {
  operation: "import" | "delete-documents" | "delete-base" | "reindex";
  embeddingSignature: string | null;
  documents?: readonly KnowledgeTextDocument[];
  files?: readonly {
    attachmentId: string;
    externalId?: string;
    replaceDocumentId?: string;
    revision?: string;
  }[];
  documentIds?: readonly string[];
  duplicatePolicy?: "reject" | "skip" | "replace";
  all?: boolean;
}
