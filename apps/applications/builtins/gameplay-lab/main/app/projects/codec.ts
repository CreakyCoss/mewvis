import type { Editor } from "../../editor";
import { isObject } from "../../editor/protocol";
import { checkManifest, manifest } from "./assets";
import { ProjectError, type Content, type ProjectFile } from "./project";
export const PROJECT_FILE = "project.json";
function validName(name: unknown): asserts name is string {
  if (typeof name !== "string" || !name.trim())
    throw new ProjectError("FORMAT", "项目需要名称");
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
    Object.keys(file).length !== 4 ||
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
  return { name: file.name, assets: file.assets, ...parsed };
}
export function encode(editor: Editor, content: Content) {
  validName(content.name);
  const assets = manifest(content.assets);
  checkManifest(assets);
  const file: ProjectFile = {
    formatVersion: 1,
    name: content.name,
    assets,
    game: editor.serialize(content.game),
  };
  return JSON.stringify(file, null, 2) + "\n";
}
