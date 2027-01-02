import {
  type ApplicationWorkspace,
  type ApplicationWorkspaces,
} from "@mewvis/plugin-sdk/data";
export type Workspace = ApplicationWorkspace;
export type Workspaces = Pick<
  ApplicationWorkspaces,
  "list" | "selectDirectory" | "get" | "create" | "remove"
>;

export function child(directory: string, name: string) {
  return directory.replace(/[\\/]+$/, "") + "/" + name;
}
export function projectPath(parent: string, name: string) {
  if (!/^(?:[\\/]|[a-z]:[\\/])/i.test(parent))
    throw new Error("请先选择存放目录。");
  if (
    !name.trim() ||
    name.length > 60 ||
    /[\x00-\x1f\\/:*?"<>|]/.test(name) ||
    /[. ]$/.test(name) ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  )
    throw new Error("文件夹名称须为 1–60 个字符，不能含路径符号或以句点结尾。");
  return child(parent, name);
}
