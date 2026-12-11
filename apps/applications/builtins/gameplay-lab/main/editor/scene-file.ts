import type { Scene } from "./core/scene/model";
import {
  parseScene,
  type SceneParseMode,
  type SceneParseResult,
} from "./core/scene/parse";
import type { EditorRegistry, RegisteredEditor } from "./editors/registry";

export interface SceneFile {
  editorId: string;
  scene: Scene;
}

type SceneFileResult =
  | { ok: true; editor: RegisteredEditor; scene: Scene }
  | Extract<SceneParseResult, { ok: false }>;

export function serializeSceneFile(editorId: string, scene: Scene) {
  return JSON.stringify({ editorId, scene }, null, 2);
}

export function readSceneFile(
  text: string,
  registry: Pick<EditorRegistry, "find">,
  mode: SceneParseMode = "play",
): SceneFileResult {
  let input: unknown;
  try {
    input = JSON.parse(text.trim());
  } catch {
    return { ok: false, path: "$", message: "场景文件不是有效的 JSON。" };
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, path: "$", message: "场景文件应为 JSON 对象。" };
  }

  const { editorId, scene } = input as Record<string, unknown>;
  if (typeof editorId !== "string" || !editorId.trim()) {
    return {
      ok: false,
      path: "$.editorId",
      message: "场景文件缺少编辑器 ID。",
    };
  }
  const editor = registry.find(editorId);
  if (!editor) {
    return {
      ok: false,
      path: "$.editorId",
      message: `未注册的编辑器：${editorId}`,
    };
  }
  if (!scene || typeof scene !== "object" || Array.isArray(scene)) {
    return { ok: false, path: "$.scene", message: "场景数据应为 JSON 对象。" };
  }
  const result = parseScene(scene, editor.config, mode);
  if (!result.ok) return { ...result, path: `$.scene${result.path.slice(1)}` };
  return { ok: true, editor, scene: result.scene };
}
