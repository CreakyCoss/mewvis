import type { Editor } from "../../editor";
import { message, type Files } from "../host/files";
import { child } from "../host/workspaces";
import type { StoragePort } from "../host/storage";
import { readContent, commitContent } from "../projects/disk";
import type { Content, DiskBase, DraftInfo } from "../projects/project";

const prefix = "gameplay-v1/drafts/";

export type Protection = {
  content: Content;
  revision: number;
  workspaceId?: string;
  modifiedAt?: number;
};
export function createRecoveryStore(
  editor: Editor,
  files: Files,
  storage: StoragePort,
) {
  const bases = new Map<string, DiskBase>();
  const key = (id: string) => prefix + id;
  const dir = async (id: string) => {
    if (!/^[a-z0-9-]{1,90}$/.test(id)) throw Error("草稿标识无效");
    return child((await files.roots()).dataPath, "gameplay-draft-" + id);
  };
  async function list() {
    const items: DraftInfo[] = [];
    for (const name of await storage.keys()) {
      if (!name.startsWith(prefix)) continue;
      const d = await storage.getItem<DraftInfo>(name);
      if (d && key(d.id) === name) items.push(d);
    }
    return items.sort((a, b) => b.updatedAt - a.updatedAt);
  }
  async function read(id: string) {
    const info = await storage.getItem<DraftInfo>(key(id));
    if (!info || info.id !== id) throw Error("本地副本不存在");
    const data = await readContent(editor, files, await dir(id));
    // Always open unbound. Replacing a live project requires its separate disk baseline.
    return { info, ...data };
  }
  async function save(id: string, p: Protection) {
    const path = await dir(id),
      base = bases.get(id);
    if (!base) await files.mkdir(path);
    const result = await commitContent(editor, files, path, p.content, base);
    bases.set(id, result.base);
    const info: DraftInfo = {
      id,
      name: p.content.name,
      revision: p.revision,
      workspaceId: p.workspaceId ?? null,
      modifiedAt: p.modifiedAt ?? null,
      updatedAt: Date.now(),
    };
    await storage.setItem(key(id), info);
  }
  async function discard(id: string) {
    const path = await dir(id);
    const record = await storage.getItem<DraftInfo>(key(id));
    if (!record && !bases.has(id)) return;
    await storage.removeItem(key(id));
    bases.delete(id);
    // Clean only the private files owned by this draft, never a user's workspace.
    try {
      const entries = await files.list(path);
      if (entries.some((x) => x.name === "assets" && x.type === "directory")) {
        for (const file of await files.list(child(path, "assets"))) {
          if (
            file.type === "file" &&
            /^[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9]+)?$/.test(file.name)
          )
            await files.remove(child(path, "assets/" + file.name));
        }
        await files.remove(child(path, "assets"));
      }
      if (entries.some((x) => x.name === "project.json" && x.type === "file"))
        await files.remove(child(path, "project.json"));
      await files.remove(path);
    } catch {
      /* A stale private file does not invalidate a successful manual save. */
    }
  }
  return {
    list,
    read,
    save,
    discard,
    async enabled() {
      return (await storage.getItem("gameplay-v1/recovery")) !== false;
    },
    setEnabled: (value: boolean) =>
      storage.setItem("gameplay-v1/recovery", value),
  };
}
export type RecoveryStore = ReturnType<typeof createRecoveryStore>;

// Timer cancellation and serialized writes are separate. A late successful write
// must be followed by the pending discard, not by a resurrected index record.
export function recoveryQueue(
  store: RecoveryStore,
  id: string,
  onError: (reason: string) => void,
  delay = 700,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let chain = Promise.resolve();
  let pending: Protection | undefined;
  let last = -1;
  function enqueue(task: () => Promise<void>) {
    chain = chain
      .then(task)
      .catch((e) => onError("本地恢复失败 · " + message(e)));
    return chain;
  }
  function flush() {
    clearTimeout(timer);
    const value = pending;
    pending = undefined;
    if (!value) return chain;
    return enqueue(async () => {
      await store.save(id, value);
      last = value.revision;
    });
  }
  function put(value: Protection) {
    clearTimeout(timer);
    pending = value;
    timer = setTimeout(() => void flush(), delay);
  }
  function clear(through = Infinity) {
    if (!pending || pending.revision <= through) {
      clearTimeout(timer);
      pending = undefined;
    }
    return enqueue(async () => {
      if (last <= through) {
        await store.discard(id);
        last = -1;
      }
    });
  }
  return { put, clear, flush };
}
