import type { FileDecoration } from "@mewvis/plugin-sdk/workspace";
import type { WorkspaceVersionFileStatus, WorkspaceVersionFileStatusKind } from "./contracts";

const versionStatusLabels: Record<WorkspaceVersionFileStatusKind, string> = {
  added: "新增",
  modified: "修改",
  deleted: "删除",
  renamed: "重命名",
  typechange: "类型",
  conflicted: "冲突",
  untracked: "未跟踪",
};

const versionStatusClasses: Record<WorkspaceVersionFileStatusKind, string> = {
  added: "bg-success/10 text-success ring-success/20",
  modified: "bg-warning/10 text-warning ring-warning/20",
  deleted: "bg-destructive/10 text-destructive ring-destructive/20",
  renamed: "bg-info/10 text-info ring-info/20",
  typechange: "bg-primary/10 text-primary ring-primary/20",
  conflicted: "bg-destructive/10 text-destructive ring-destructive/20",
  untracked: "bg-muted text-muted-foreground ring-border",
};

export const decorate = (file: WorkspaceVersionFileStatus): FileDecoration => ({
  path: file.path,
  label: versionStatusLabels[file.status],
  title: file.previousPath ? `${file.previousPath} → ${file.path}` : undefined,
  className: versionStatusClasses[file.status],
});
