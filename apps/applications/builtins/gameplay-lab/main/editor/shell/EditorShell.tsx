import {
  ArrowLeft,
  ChevronRight,
  Download,
  Layers3,
  Play,
  Redo2,
  Save,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { editableView } from "../core/scene/edit";
import type { Scene } from "../core/scene/model";
import type { EditorRegistry, RegisteredEditor } from "../editors/registry";
import { EditorWorkspace } from "./EditorWorkspace";
import { SceneFileDialog } from "./SceneFileDialog";
import { ScenePlayback } from "./preview/ScenePlayback";
import {
  readSceneFile,
  serializeSceneFile,
  type SceneFile,
} from "../scene-file";
import { useEditorSession } from "./session";

export function EditorShell({
  initialEditor,
  registry,
  close,
  copyText,
  initialScene,
  onSave,
}: {
  initialEditor: RegisteredEditor;
  registry: EditorRegistry;
  close(): void;
  copyText?(text: string): Promise<void>;
  initialScene?: Scene;
  onSave?(file: SceneFile): Promise<void>;
}) {
  const session = useEditorSession(initialEditor, initialScene);
  const root = useRef<HTMLDivElement>(null);
  const closeDialog = useRef<HTMLDialogElement>(null);
  const saving = useRef(false);
  const [savePending, setSavePending] = useState(false);
  const [saveStatus, setSaveStatus] = useState<{ error: string }>();
  const [saved, setSaved] = useState<SceneFile>(() => ({
    editorId: session.editor.id,
    scene: session.current.scene,
  }));

  useEffect(() => {
    root.current?.focus();
  }, []);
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
  const dirty = saved.editorId !== editor.id || saved.scene !== scene;

  async function save(closeAfter = false) {
    if (!onSave || !dirty || saving.current) return;
    saving.current = true;
    setSavePending(true);
    setSaveStatus(undefined);
    const file = { editorId: editor.id, scene };
    try {
      await onSave(file);
      setSaved(file);
      if (closeAfter) close();
    } catch (error) {
      closeDialog.current?.close();
      setSaveStatus({
        error: error instanceof Error ? error.message : String(error),
      });
    } finally {
      saving.current = false;
      setSavePending(false);
    }
  }

  function requestClose() {
    if (saving.current) return;
    if (onSave && dirty) closeDialog.current?.showModal();
    else close();
  }

  function importScene(text: string) {
    const result = readSceneFile(text, registry, onSave ? "draft" : "play");
    if (!result.ok) return `${result.message} (${result.path})`;
    openScene(result.editor, result.scene);
  }

  return (
    <div
      className="scene-editor-root editor"
      ref={root}
      tabIndex={-1}
      onKeyDown={(event) => {
        const shortcut = event.metaKey || event.ctrlKey;
        if (onSave && shortcut && event.key.toLowerCase() === "s") {
          event.preventDefault();
          if (!fileMode && !closeDialog.current?.open) void save();
          return;
        }
        if (
          preview ||
          fileMode ||
          (event.target instanceof HTMLElement &&
            event.target.closest("input, textarea, select"))
        )
          return;
        if (shortcut && event.key.toLowerCase() === "z") {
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
        {onSave && (
          <span
            className="scene-save-status"
            role={saveStatus ? "alert" : "status"}
          >
            {saveStatus
              ? saveStatus.error
              : savePending
                ? "正在保存…"
                : dirty
                  ? "未保存"
                  : "已保存"}
          </span>
        )}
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
              {onSave && (
                <button
                  type="button"
                  className="button"
                  disabled={!dirty || savePending}
                  onClick={() => void save()}
                >
                  <Save size={16} /> 保存
                </button>
              )}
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
            disabled={savePending}
            onClick={requestClose}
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
      {onSave && (
        <dialog
          ref={closeDialog}
          onCancel={(event) => {
            if (saving.current) event.preventDefault();
          }}
          className="scene-file-dialog"
          aria-labelledby="unsaved-scene-title"
        >
          <div className="scene-file-content">
            <h2 id="unsaved-scene-title">场景有未保存的修改</h2>
            <div className="scene-file-actions">
              <button
                type="button"
                className="button"
                onClick={() => closeDialog.current?.close()}
              >
                继续编辑
              </button>
              <button
                type="button"
                className="button"
                disabled={savePending}
                onClick={close}
              >
                不保存并关闭
              </button>
              <button
                type="button"
                className="button primary"
                disabled={savePending}
                onClick={() => void save(true)}
              >
                保存并关闭
              </button>
            </div>
          </div>
        </dialog>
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
