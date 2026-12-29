import type { Editor } from "../../editor";
import { isObject } from "../../editor/protocol";
import { checkManifest, manifest } from "./assets";
import {
  ProjectError,
  type Content,
  type ProjectFile,
  type ProjectAsset,
  type ProjectCover,
} from "./project";
export const PROJECT_FILE = "project.json";
function validName(name: unknown): asserts name is string {
  if (typeof name !== "string" || !name.trim())
    throw new ProjectError("FORMAT", "项目需要名称");
}
export function readCover(
  raw: unknown,
  assets: readonly ProjectAsset[],
): ProjectCover | undefined {
  if (raw === undefined) return;
  const within = (value: unknown, min: number, max: number) =>
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max;
  if (
    !isObject(raw) ||
    !within(raw.x, 0, 100) ||
    !within(raw.y, 0, 100) ||
    !within(raw.zoom, 100, 210) ||
    typeof raw.source !== "string" ||
    !["art", "scene", "asset"].includes(raw.source) ||
    Object.keys(raw).some(
      (key) => !["source", "x", "y", "zoom", "assetId"].includes(key),
    ) ||
    (raw.source === "asset"
      ? !assets.some((a) => a.id === raw.assetId && a.type.startsWith("image/"))
      : raw.assetId !== undefined)
  )
    throw new ProjectError("FORMAT", "项目封面取景或图片引用无效。");
  return Object.freeze({ ...raw }) as ProjectCover;
}
export function decode(editor: Editor, raw: string) {
  let file: unknown;
  try {
    file = JSON.parse(raw);
  } catch {
    throw new ProjectError("FORMAT", "project.json 不是有效的 JSON 文件");
  }
  if (
    !isObject(file) ||
    file.formatVersion !== 1 ||
    Object.keys(file).some(
      (key) =>
        !["formatVersion", "name", "assets", "game", "cover"].includes(key),
    ) ||
    !Object.hasOwn(file, "game")
  )
    throw new ProjectError(
      "FORMAT",
      "无法识别这个项目版本，原文件不会被改写。",
    );
  validName(file.name);
  checkManifest(file.assets);
  const parsed = editor.parse(file.game);
  if (!parsed.ok)
    throw new ProjectError("DOCUMENT", parsed.diagnostics[0].message);
  const cover = readCover(file.cover, file.assets);
  return {
    name: file.name,
    assets: file.assets,
    ...(cover ? { cover } : {}),
    ...parsed,
  };
}
export function encode(editor: Editor, content: Content) {
  validName(content.name);
  const assets = manifest(content.assets);
  checkManifest(assets);
  const file: ProjectFile = {
    formatVersion: 1,
    name: content.name,
    cover: readCover(content.cover, assets),
    assets,
    game: editor.serialize(content.game),
  };
  return JSON.stringify(file, null, 2) + "\n";
}
