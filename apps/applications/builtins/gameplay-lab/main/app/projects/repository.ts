import type { Editor } from "../../editor";
import { message, type Files } from "../host/files";
import {
  projectPath,
  type Workspaces,
  type Workspace,
} from "../host/workspaces";
import type { StoragePort } from "../host/storage";
import { commitContent, readContent } from "./disk";
import {
  ProjectError,
  type Content,
  type DiskBase,
  type OpenedProject,
  type ProjectListItem,
  type Receipt,
  type Reservation,
} from "./project";

const PENDING = "gameplay-v1/creating/";
const RECENT = "gameplay-v1/recent/";
type Recent = { name: string; time: number };
export function createRepository(
  editor: Editor,
  workspaces: Workspaces,
  files: Files,
  storage: StoragePort,
) {
  const reserved = new WeakSet<Reservation>();
  const writing = new Set<string>();
  async function remember(ws: Workspace, name: string) {
    try {
      await storage.setItem(RECENT + ws.id, { name, time: Date.now() });
    } catch {
      return "项目已就绪，最近列表未更新。";
    }
  }
  async function list() {
    const rows: ProjectListItem[] = [];
    for (const workspace of await workspaces.list()) {
      if (workspace.isDefault) continue;
      const recent = await storage
        .getItem<Recent>(RECENT + workspace.id)
        .catch(() => null);
      const row: ProjectListItem = {
        workspace,
        title: recent?.name ?? workspace.name,
        lastUsed: recent?.time,
      };
      try {
        const entries = await files.list(workspace.path);
        if (
          !entries.some((e) => e.name === "project.json" && e.type === "file")
        ) {
          const creating = await storage
            .getItem(PENDING + workspace.id)
            .catch(() => null);
          if (
            !creating &&
            !recent &&
            !entries.some((e) => e.name === "scene.json")
          )
            continue;
          row.issue = creating
            ? "尚未完成首次保存"
            : entries.some((e) => e.name === "scene.json")
              ? "旧版场景"
              : "项目文件缺失";
        }
      } catch (e) {
        row.issue = message(e);
      }
      rows.push(row);
    }
    return rows.sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0));
  }
  async function open(id: string): Promise<OpenedProject> {
    const workspace = await workspaces.get(id);
    const loaded = await readContent(editor, files, workspace.path);
    await remember(workspace, loaded.content.name);
    return { workspace, ...loaded };
  }
  async function reserve(
    parent: string,
    folder: string,
  ): Promise<Reservation | null> {
    const name = folder.trim(),
      path = projectPath(parent, name);
    const workspace = await workspaces.create({ path, name, exclusive: true });
    if (!workspace) return null;
    const ticket = Object.freeze({ workspace });
    reserved.add(ticket);
    await storage.setItem(PENDING + workspace.id, true).catch(() => {});
    return ticket;
  }
  async function write(
    target: Workspace,
    content: Content,
    base?: DiskBase,
  ): Promise<Receipt> {
    if (writing.has(target.id))
      throw new ProjectError("SAVE_BUSY", "正在保存此项目");
    writing.add(target.id);
    try {
      const workspace = await workspaces.get(target.id);
      if (workspace.path !== target.path)
        throw new ProjectError("LOCATION_CHANGED", "工作区位置已改变");
      const result = await commitContent(
        editor,
        files,
        workspace.path,
        content,
        base,
      );
      const notice = await remember(workspace, content.name);
      return { workspace, ...result, notice };
    } finally {
      writing.delete(target.id);
    }
  }
  return {
    list,
    open,
    reserve,
    reveal: files.reveal ? (path: string) => files.reveal!(path) : undefined,
    selectDirectory: () => workspaces.selectDirectory(),
    async registerExisting(path: string) {
      const workspace = await workspaces.create({
        path,
        name: path.split(/[\\/]/).filter(Boolean).at(-1) ?? "游戏项目",
      });
      return workspace;
    },
    async detach(id: string) {
      await workspaces.remove({ id, deleteContent: false });
      await storage.removeItem(RECENT + id);
      await storage.removeItem(PENDING + id);
    },
    async publish(ticket: Reservation, content: Content) {
      if (!reserved.has(ticket))
        throw new ProjectError("EXPIRED", "该创建请求已过期");
      const receipt = await write(ticket.workspace, content);
      reserved.delete(ticket);
      await storage.removeItem(PENDING + ticket.workspace.id).catch(() => {});
      return receipt;
    },
    save: (target: Workspace, expected: DiskBase, content: Content) =>
      write(target, content, expected),
  };
}
export type Repository = ReturnType<typeof createRepository>;
