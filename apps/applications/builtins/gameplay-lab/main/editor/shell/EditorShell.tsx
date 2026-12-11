import {
  ArrowLeft,
  ChevronRight,
  Download,
  Layers3,
  Play,
  Redo2,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { useState } from "react";
import { editableView } from "../core/scene/edit";
import type { EditorRegistry, RegisteredEditor } from "../editors/registry";
import { EditorWorkspace } from "./EditorWorkspace";
import { SceneFileDialog } from "./SceneFileDialog";
import { ScenePlayback } from "./preview/ScenePlayback";
import { readSceneFile, serializeSceneFile } from "./scene-file";
import { useEditorSession } from "./session";

export function EditorShell({
  initialEditor,
  registry,
  close,
  copyText,
}: {
  initialEditor: RegisteredEditor;
  registry: EditorRegistry;
  close(): void;
  copyText?(text: string): Promise<void>;
}) {
  const session = useEditorSession(initialEditor);
  const [preview, setPreview] = useState(false);
  const [fileMode, setFileMode] = useState<"import" | "export">();
  const {
    editor,
    current: { scene, selected },
    past,
    future,
    undo,
    redo,
    openScene,
  } = session;
  const { components, behaviors } = editor.config;
  const view = editableView(scene, selected, components);

  function importScene(text: string) {
    const result = readSceneFile(text, registry);
    if (!result.ok) return `${result.message} (${result.path})`;
    openScene(result.editor, result.scene);
  }

  return (
    <div
      className="scene-editor-root editor"
      onKeyDown={(event) => {
        if (
          preview ||
          fileMode ||
          (event.target instanceof HTMLElement &&
            event.target.closest("input, textarea, select"))
        )
          return;
        if (
          (event.metaKey || event.ctrlKey) &&
          event.key.toLowerCase() === "z"
        ) {
          event.preventDefault();
          if (event.shiftKey) redo();
          else undo();
        }
      }}
    >
      <header className="app-header">
        <div className="brand">
          <div className="brand-mark">
            <Layers3 size={22} />
          </div>
          <h1>{editor.label}</h1>
        </div>
        <div className="header-scene">
          <ChevronRight size={15} />
          <span>{scene.root.name || "未命名场景"}</span>
        </div>
        <div className="header-actions">
          {preview ? (
            <button
              type="button"
              className="button primary"
              onClick={() => setPreview(false)}
            >
              <ArrowLeft size={16} /> 返回编辑
            </button>
          ) : (
            <>
              <div className="history-buttons">
                <button
                  type="button"
                  className="icon-button"
                  aria-label="撤销"
                  title="撤销"
                  disabled={!past.length}
                  onClick={undo}
                >
                  <Undo2 size={17} />
                </button>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="重做"
                  title="重做"
                  disabled={!future.length}
                  onClick={redo}
                >
                  <Redo2 size={17} />
                </button>
              </div>
              <button
                type="button"
                className="icon-button"
                aria-label="导入场景"
                title="导入场景"
                onClick={() => setFileMode("import")}
              >
                <Upload size={17} />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="导出场景"
                title="导出场景"
                onClick={() => setFileMode("export")}
              >
                <Download size={17} />
              </button>
              <button
                type="button"
                className="button primary"
                disabled={!view}
                onClick={() => setPreview(true)}
              >
                <Play size={15} fill="currentColor" /> 试玩场景
              </button>
            </>
          )}
          <button
            type="button"
            className="icon-button close-editor"
            aria-label="关闭编辑器"
            title="关闭编辑器"
            onClick={close}
          >
            <X size={19} />
          </button>
        </div>
      </header>
      {preview ? (
        <ScenePlayback
          scene={scene}
          initialView={view?.id}
          registry={components}
          behaviors={behaviors}
        />
      ) : (
        <EditorWorkspace
          key={session.documentRevision}
          session={session}
          view={view}
        />
      )}
      {fileMode && (
        <SceneFileDialog
          mode={fileMode}
          exportText={
            fileMode === "export" ? serializeSceneFile(editor.id, scene) : ""
          }
          close={() => setFileMode(undefined)}
          importScene={importScene}
          copyText={copyText}
        />
      )}
    </div>
  );
}
