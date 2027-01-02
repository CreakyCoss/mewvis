import type { WorkspaceActions } from "@mewvis/plugin-sdk/workspace";
import { operation } from "../main/server/service";

export default {
  changes: operation("changes"),
  status: operation("status"),
  initialize: operation("initialize"),
  diff: operation("diff"),
  discard: operation("discard"),
  commit: operation("commit"),
  createBranch: operation("createBranch"),
  switchBranch: operation("switchBranch"),
  versions: operation("versions"),
  files: operation("files"),
  commitDiff: operation("commitDiff"),
  restoreFile: operation("restoreFile"),
} satisfies WorkspaceActions;
