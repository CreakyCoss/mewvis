import { invoke, listen } from "@/transport";

export type WorkspaceFileEntry = {
  path: string;
  name: string;
  isDirectory: boolean;
  size: number | null;
  updatedAt: number | null;
};

export type WorkspaceFile = {
  path: string;
  content: string;
  updatedAt: number | null;
};

export type WorkspaceFileRevisionCondition = {
  relativePath: string;
  expectedRevision: number | null;
};

export type WorkspaceFileWrite = {
  relativePath: string;
  content: string;
};

export type WorkspaceFileWriteResult = {
  writtenPaths: string[];
  deletedPaths: string[];
};

export async function watchWorkspaceFiles(workspacePath: string, onChange: () => void): Promise<() => void> {
  let watchId: string | undefined;
  const unlisten = await listen<{ watchId: string }>("workspace_files_changed", ({ payload }) => {
    if (payload.watchId === watchId) onChange();
  });
  try {
    watchId = await invoke<string>("watch_workspace_files", { input: { workspacePath } });
    // Refresh after registration to cover changes before the watch id reached the browser.
    onChange();
  } catch (error) {
    unlisten();
    throw error;
  }
  return () => {
    unlisten();
    void invoke("unwatch_workspace_files", { input: { watchId } }).catch(() => {});
  };
}

export async function listWorkspaceFiles(workspacePath: string) {
  return invoke<WorkspaceFileEntry[]>("list_workspace_files", {
    input: { workspacePath },
  });
}

export async function readWorkspaceFile(workspacePath: string, relativePath: string) {
  return invoke<WorkspaceFile>("read_workspace_file", {
    input: { workspacePath, relativePath },
  });
}

export async function readWorkspaceFileOptional(workspacePath: string, relativePath: string) {
  return invoke<WorkspaceFile | null>("read_workspace_file_optional", {
    input: { workspacePath, relativePath },
  });
}

export async function writeWorkspaceFile(workspacePath: string, relativePath: string, content: string) {
  return invoke<WorkspaceFile>("write_workspace_file", {
    input: { workspacePath, relativePath, content },
  });
}

export async function writeWorkspaceFilesAtomic(
  workspacePath: string,
  files: WorkspaceFileWrite[],
  deletePaths: string[] = [],
  revisionCondition?: WorkspaceFileRevisionCondition,
) {
  return invoke<WorkspaceFileWriteResult>("write_workspace_files_atomic", {
    input: { workspacePath, files, deletePaths, revisionCondition },
  });
}

export async function deleteWorkspaceFile(workspacePath: string, relativePath: string) {
  return invoke<void>("delete_workspace_file", {
    input: { workspacePath, relativePath },
  });
}
