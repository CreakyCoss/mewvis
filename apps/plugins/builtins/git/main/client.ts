import type { WorkspaceClient } from "@mewvis/plugin-sdk/workspace";
import type { WorkspaceVersionControlClient } from "./contracts";

export const gitClient = ({ invoke, subscribe }: WorkspaceClient): WorkspaceVersionControlClient => ({
  subscribe,
  changes: () => invoke("changes"),
  status: () => invoke("status"),
  initialize: () => invoke("initialize"),
  diff: (relativePath) => invoke("diff", { relativePath }),
  discard: (relativePath) => invoke("discard", { relativePath }),
  commit: (message, relativePaths) => invoke("commit", { message, relativePaths }),
  createBranch: (branchName) => invoke("createBranch", { branchName }),
  switchBranch: (branchName) => invoke("switchBranch", { branchName }),
  versions: (branchName) => invoke("versions", { branchName }),
  files: (versionId) => invoke("files", { versionId }),
  commitDiff: (versionId, relativePath) => invoke("commitDiff", { versionId, relativePath }),
  restoreFile: (versionId, relativePath) => invoke("restoreFile", { versionId, relativePath }),
});
