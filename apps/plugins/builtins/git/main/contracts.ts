export type WorkspaceVersionFileStatusKind =
  "added" | "modified" | "deleted" | "renamed" | "typechange" | "conflicted" | "untracked";

export type WorkspaceVersionFileStatus = {
  path: string;
  previousPath: string | null;
  status: WorkspaceVersionFileStatusKind;
  isStaged: boolean;
};

export type WorkspaceVersionBranch = {
  name: string;
  shortHead: string | null;
  isCurrent: boolean;
};

export type WorkspaceVersionControlStatus = {
  isEnabled: boolean;
  currentRef: string | null;
  head: string | null;
  branches: WorkspaceVersionBranch[];
  hasVersions: boolean;
  hasChanges: boolean;
  files: WorkspaceVersionFileStatus[];
};

export type WorkspaceVersionFileDiff = {
  path: string;
  patch: string;
};

export type WorkspaceVersion = {
  id: string;
  shortId: string;
  summary: string;
  authorName: string;
  timestamp: number;
};

export type WorkspaceVersionFileEntry = {
  path: string;
  previousPath: string | null;
  status: WorkspaceVersionFileStatusKind;
};

export type CreateWorkspaceVersionResult = {
  version: WorkspaceVersion;
  status: WorkspaceVersionControlStatus;
};

/** A host-bound workspace. Callers cannot change roots or execute arbitrary Git arguments. */
export interface WorkspaceVersionControlClient {
  subscribe(refresh: () => void): () => void;
  status(): Promise<WorkspaceVersionControlStatus>;
  changes(): Promise<WorkspaceVersionFileStatus[]>;
  initialize(): Promise<WorkspaceVersionControlStatus>;
  diff(path: string): Promise<WorkspaceVersionFileDiff>;
  discard(path: string): Promise<WorkspaceVersionControlStatus>;
  commit(message: string, paths: string[]): Promise<CreateWorkspaceVersionResult>;
  createBranch(name: string): Promise<WorkspaceVersionControlStatus>;
  switchBranch(name: string): Promise<WorkspaceVersionControlStatus>;
  versions(branch?: string): Promise<WorkspaceVersion[]>;
  files(versionId: string): Promise<WorkspaceVersionFileEntry[]>;
  commitDiff(versionId: string, path: string): Promise<WorkspaceVersionFileDiff>;
  restoreFile(versionId: string, path: string): Promise<void>;
}
