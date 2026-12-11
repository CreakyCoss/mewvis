import { createElement } from "react";
import { editorRegistry, type EditorRegistry } from "./editors/registry";
import { EditorHost } from "./host/EditorHost";
import { PreviewHost } from "./host/PreviewHost";
import "./host/styles.css";

export { createEditorConfig, type EditorDefinition } from "./core/definition";
export type { BehaviorItem } from "./core/behaviors/contracts";
export type { ComponentEntry } from "./core/components/registry";
export type { ComponentDefinition } from "./core/components/types";
export type { Scene } from "./core/scene/model";
export { parseScene } from "./core/scene/parse";
export {
  createEditorRegistry,
  editorRegistry,
  type EditorRegistry,
} from "./editors/registry";
export type {
  EditorPageProps,
  EditorRegistration,
  PreviewPageProps,
} from "./host/types";

interface EditorSelection {
  editorId?: string;
  registry?: EditorRegistry;
}

export function SceneEditor({
  editorId,
  registry = editorRegistry,
  close,
}: EditorSelection & { close(): void }) {
  const editor = registry.resolve(editorId);
  return createElement(EditorHost, { ...editor, key: editor.id, close });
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
    createElement(PreviewHost, {
      key: editor.id,
      scene,
      initialView,
      registry: editor.config.components,
      behaviors: editor.config.behaviors,
      Page: editor.pages?.Preview,
    }),
  );
}
