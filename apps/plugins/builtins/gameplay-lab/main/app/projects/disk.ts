import type { Editor } from "../../editor";
import { hasCode, type FileInfo, type Files } from "../host/files";
import { child } from "../host/workspaces";
import { assetIssues, sameBytes } from "./assets";
import { decode, encode, PROJECT_FILE } from "./codec";
import { projectArt } from "./artwork";
import {
  ProjectError,
  type Asset,
  type Content,
  type DiskBase,
  type ProjectAsset,
} from "./project";

const MAX_DOCUMENT = 32 * 1024 * 1024;
export const changed = () =>
  new ProjectError("FILE_CHANGED", "磁盘内容已更改。请重新打开或另存副本。");
const invalidLink = () =>
  new ProjectError("UNSAFE_PATH", "只可使用项目目录内的普通文件。");
export function isProjectFile(entry: FileInfo) {
  return entry.type === "file" && entry.name === PROJECT_FILE;
}
async function readMain(files: Files, path: string) {
  const before = (await files.list(path)).find(isProjectFile);
  if (!before)
    throw new ProjectError("NO_PROJECT", "目录中没有 " + PROJECT_FILE);
  const file = child(path, PROJECT_FILE);
  const raw = await files.readText(file, { maxBytes: MAX_DOCUMENT });
  const after = await files.stat(file);
  if (after.size !== before.size || after.modifiedAt !== before.modifiedAt)
    throw changed();
  return { raw, size: after.size, modifiedAt: after.modifiedAt };
}
// list omits symlinks. Resolve only one validated child of the real assets folder.
async function assetNames(files: Files, path: string, create = false) {
  const dir = child(path, "assets");
  const folder = (await files.list(path)).find((i) => i.name === "assets");
  if (!folder) {
    if (!create) return new Set<string>();
    try {
      await files.mkdir(dir);
    } catch (e) {
      if (hasCode(e, "FILE_EXISTS")) throw invalidLink();
      throw e;
    }
    if (
      !(await files.list(path)).some(
        (f) => f.name === "assets" && f.type === "directory",
      )
    )
      throw invalidLink();
  } else if (folder.type !== "directory") throw invalidLink();
  return new Set(
    (await files.list(dir))
      .filter((x) => x.type === "file")
      .map((x) => "assets/" + x.name),
  );
}
async function readResource(files: Files, path: string) {
  const stat = await files.stat(path);
  const data = await files.readBinary(path, {
    maxBytes: Math.max(stat.size, 1),
  });
  const end = await files.stat(path);
  if (stat.modifiedAt !== end.modifiedAt || data.length !== end.size)
    throw changed();
  return data;
}
async function loadAssets(files: Files, path: string, list: ProjectAsset[]) {
  const assets: Asset[] = [];
  if (!list.length) return assets;
  const names = await assetNames(files, path);
  const cache = new Map<string, Blob>();
  for (const entry of list) {
    let blob = cache.get(entry.path);
    if (!blob && names.has(entry.path)) {
      const bytes = await readResource(files, child(path, entry.path));
      blob = new Blob([new Uint8Array(bytes)], { type: entry.type });
      cache.set(entry.path, blob);
    }
    assets.push(Object.freeze({ ...entry, blob }));
  }
  return assets;
}
/** Browsing the strip never reads unrelated project assets or creates a save baseline. */
export async function readPoster(editor: Editor, files: Files, path: string) {
  const file = await readMain(files, path);
  const { game, name, cover, assets } = decode(editor, file.raw);
  const picture = projectArt(game, cover);
  const visible = assets.filter(
    (a) =>
      a.type.startsWith("image/") &&
      (a.id === picture.background || a.id === picture.sprites?.asset),
  );
  return {
    game,
    name,
    cover,
    assets: await loadAssets(files, path, visible),
    modifiedAt: file.modifiedAt,
  };
}
export async function readContent(editor: Editor, files: Files, path: string) {
  const file = await readMain(files, path);
  const {
    name,
    cover,
    assets: list,
    game,
    diagnostics,
    readOnly,
  } = decode(editor, file.raw);
  const assets = Object.freeze(await loadAssets(files, path, list));
  const problems = assetIssues(editor.validate(game).assetUses, assets);
  return {
    base: { ...file, assets },
    content: Object.freeze({ name, game, assets, ...(cover ? { cover } : {}) }),
    diagnostics: [...diagnostics, ...problems],
    readOnly,
  };
}
async function verifyAssets(
  files: Files,
  path: string,
  assets: readonly Asset[],
) {
  if (!assets.length) return;
  const names = await assetNames(files, path);
  // One in-memory image can back multiple files that change independently.
  const seen = new Set<string>();
  for (const asset of assets) {
    if (!asset.blob) {
      if (names.has(asset.path)) throw changed();
      continue;
    }
    if (!names.has(asset.path)) throw changed();
    if (
      !seen.has(asset.path) &&
      !(await sameBytes(
        asset.blob,
        await readResource(files, child(path, asset.path)),
      ))
    )
      throw changed();
    seen.add(asset.path);
  }
}
async function verifyBase(files: Files, path: string, base: DiskBase) {
  const current = await readMain(files, path);
  if (
    current.raw !== base.raw ||
    current.modifiedAt !== base.modifiedAt ||
    current.size !== base.size
  )
    throw changed();
  await verifyAssets(files, path, base.assets);
}
export async function commitContent(
  editor: Editor,
  files: Files,
  path: string,
  content: Content,
  base?: DiskBase,
) {
  const file = child(path, PROJECT_FILE);
  const raw = encode(editor, content);
  if (new TextEncoder().encode(raw).length > MAX_DOCUMENT)
    throw new ProjectError("TOO_LARGE", "项目主文件超过 32 MiB，请精简内容。");
  if (base) await verifyBase(files, path, base);
  const names = content.assets.length
    ? await assetNames(files, path, true)
    : new Set();
  for (const asset of content.assets) {
    const full = child(path, asset.path);
    if (!asset.blob) {
      if (base?.assets.some((a) => a.path === asset.path && !a.blob)) continue;
      throw new ProjectError("MISSING_ASSET", "需要重新选择资源 · " + asset.id);
    }
    if (names.has(asset.path)) {
      if (!(await sameBytes(asset.blob, await readResource(files, full))))
        throw new ProjectError(
          "FILE_EXISTS",
          "资源路径已被不同内容占用 · " + asset.path,
        );
      continue;
    }
    await files.writeBinary(
      full,
      new Uint8Array(await asset.blob.arrayBuffer()),
    );
    names.add(asset.path);
  }
  if (base) await verifyBase(files, path, base);
  if (!base && (await files.list(path)).some((x) => x.name === PROJECT_FILE))
    throw new ProjectError("FILE_EXISTS", "目录中已经存在项目");
  try {
    const info = await files.writeText(
      file,
      raw,
      base
        ? { overwrite: true, expectedModifiedAt: base.modifiedAt }
        : undefined,
    );
    return {
      verified: false,
      base: {
        raw,
        size: info.size,
        modifiedAt: info.modifiedAt,
        assets: content.assets,
      },
    };
  } catch (error) {
    if (hasCode(error, "FILE_CHANGED", "FILE_EXISTS", "PERMISSION_DENIED"))
      throw error;
    // The transport may have failed after the atomic replace. Never blindly retry.
    let after;
    try {
      after = await readMain(files, path);
    } catch (e) {
      if (!base && hasCode(e, "NO_PROJECT")) throw error;
      throw new ProjectError(
        "OUTCOME_UNKNOWN",
        "保存结果待核实，请先重新打开或另存副本。",
        { cause: error },
      );
    }
    if (after.raw === raw) {
      await verifyAssets(files, path, content.assets);
      return { verified: true, base: { ...after, assets: content.assets } };
    }
    if (base && base.raw === after.raw) throw error;
    throw changed();
  }
}
