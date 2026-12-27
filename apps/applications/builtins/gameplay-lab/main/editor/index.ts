import { createElement } from "react";
import { editorRegistry, type EditorRegistry } from "./editors/registry";
import type { Scene } from "./core/scene/model";
import type { SceneFile } from "./scene-file";
import { EditorShell } from "./shell/EditorShell";
import { ScenePlayback } from "./shell/preview/ScenePlayback";
import "./shell/styles.css";

export { createEditorConfig, type EditorDefinition } from "./core/definition";
export type { BehaviorItem } from "./core/behaviors/contracts";
export type { ComponentEntry } from "./core/components/registry";
export type {
  ComponentDefinition,
  ComponentEditor,
  ComponentEditorProps,
  ComponentPreview,
} from "./core/components/types";
export type { Scene } from "./core/scene/model";
export { parseScene } from "./core/scene/parse";
export {
  readSceneFile,
  serializeSceneFile,
  type SceneFile,
} from "./scene-file";
export {
  createEditorRegistry,
  editorRegistry,
  type EditorRegistry,
} from "./editors/registry";
export type { EditorRegistration, RulePresetOption } from "./editors/types";

interface EditorSelection {
  editorId?: string;
  registry?: EditorRegistry;
}

export function SceneEditor({
  editorId,
  registry = editorRegistry,
  close,
  copyText,
  initialScene,
  onSave,
}: EditorSelection & {
  close(): void;
  copyText?(text: string): Promise<void>;
  initialScene?: Scene;
  onSave?(file: SceneFile): Promise<void>;
}) {
  const editor = registry.resolve(editorId);
  return createElement(EditorShell, {
    initialEditor: editor,
    key: editor.id,
    registry,
    close,
    copyText,
    initialScene,
    onSave,
  });
}

export function ScenePreview({
  editorId,
  registry = editorRegistry,
  scene,
  initialView,
}: EditorSelection & { scene: unknown; initialView?: string }) {
  const editor = registry.resolve(editorId);
  return createElement(
    "div",
    { className: "scene-editor-root editor" },
    createElement(ScenePlayback, {
      key: editor.id,
      scene,
      initialView,
      registry: editor.config.components,
      behaviors: editor.config.behaviors,
    }),
  );
}
