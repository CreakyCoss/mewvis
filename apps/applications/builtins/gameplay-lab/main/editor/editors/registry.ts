import { createEditorConfig, type EditorConfig } from "../core/definition";
import type { EditorRegistration } from "./types";
import { defaultEditor } from "./default";

export type RegisteredEditor = Omit<EditorRegistration, "definition"> & {
  config: EditorConfig;
};

export function createEditorRegistry(
  editors: readonly EditorRegistration[],
  defaultId: string,
) {
  const entries = new Map<string, RegisteredEditor>();
  for (const { definition, ...editor } of editors) {
    if (!editor.id.trim() || entries.has(editor.id)) {
      throw new Error(`编辑器 ID 重复或为空：${editor.id}`);
    }
    entries.set(editor.id, {
      ...editor,
      config: createEditorConfig(definition),
    });
  }
  if (!entries.has(defaultId))
    throw new Error(`默认编辑器未注册：${defaultId}`);

  return {
    defaultId,
    list: () => [...entries.values()].map(({ id, label }) => ({ id, label })),
    find: (id: string) => entries.get(id),
    resolve(id = defaultId) {
      const editor = entries.get(id);
      if (!editor) throw new Error(`未注册的编辑器：${id}`);
      return editor;
    },
  };
}

export type EditorRegistry = ReturnType<typeof createEditorRegistry>;
export const editorRegistry = createEditorRegistry(
  [defaultEditor],
  defaultEditor.id,
);
