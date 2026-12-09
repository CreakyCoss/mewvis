import {
  Hand,
  LocateFixed,
  Minus,
  MousePointer2,
  Plus,
  Redo2,
  Undo2,
} from "lucide-react";
import { useState, type KeyboardEvent, type ReactNode } from "react";
import type { Issue } from "../../game-design/shared/contracts";
import { clampEditorScale } from "./EditorViewport";
import "./styles.css";

interface EditorPane {
  label: string;
  title: string;
  detail?: ReactNode;
  content: ReactNode;
}

type HistoryControls = {
  canUndo: boolean;
  canRedo: boolean;
  undo(): void;
  redo(): void;
};

export function useEditorViewport() {
  const [pan, setPan] = useState(false);
  const [zoom, setZoom] = useState<number | null>(null);
  const [fit, setFit] = useState(1);
  return { pan, setPan, zoom, setZoom, fit, setFit };
}

export function EditorWorkbench({
  title,
  className = "",
  history,
  viewport,
  chooseTool,
  actions,
  outliner,
  canvas,
  inspector,
  issues,
  onIssue,
  selection,
  onEscape,
}: {
  title: string;
  className?: string;
  history: HistoryControls;
  viewport?: ReturnType<typeof useEditorViewport>;
  chooseTool?(pan: boolean): void;
  actions?: ReactNode;
  outliner: EditorPane;
  canvas: EditorPane;
  inspector: EditorPane;
  issues: Issue[];
  onIssue?(path: string): void;
  selection: ReactNode;
  onEscape?(event: KeyboardEvent): void;
}) {
  const scale = viewport?.zoom ?? viewport?.fit ?? 1;
  function shortcuts(event: KeyboardEvent) {
    if (event.key === "Escape") onEscape?.(event);
    if (
      event.defaultPrevented ||
      event.altKey ||
      !(event.ctrlKey || event.metaKey)
    )
      return;
    if (
      event.target instanceof HTMLElement &&
      event.target.closest("input, select, textarea, [contenteditable]")
    )
      return;
    const key = event.key.toLowerCase();
    const redo = key === "y" || (key === "z" && event.shiftKey);
    if (redo ? history.canRedo : key === "z" && history.canUndo) {
      event.preventDefault();
      if (redo) history.redo();
      else history.undo();
    }
  }
  const heading = ({ title, detail }: EditorPane) => (
    <div className="editor-pane-heading">
      <h2>{title}</h2>
      {detail && <span>{detail}</span>}
    </div>
  );
  return (
    <section
      className={`editor-workbench ${className}`}
      aria-label={title}
      onKeyDown={shortcuts}
    >
      <header className="editor-toolbar">
        <h1>{title}</h1>
        <div className="editor-controls">
          <div className="editor-tool-group" role="group" aria-label="编辑历史">
            <button
              type="button"
              className="button"
              aria-label="撤销"
              title="撤销 · Ctrl/⌘ Z"
              disabled={!history.canUndo}
              onClick={history.undo}
            >
              <Undo2 size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="button"
              aria-label="重做"
              title="重做 · Ctrl/⌘ Shift Z"
              disabled={!history.canRedo}
              onClick={history.redo}
            >
              <Redo2 size={16} aria-hidden="true" />
            </button>
          </div>
          {viewport && (
            <>
              <div
                className="editor-tool-group"
                role="group"
                aria-label="画布工具"
              >
                <button
                  type="button"
                  className="button"
                  aria-label="选择工具"
                  title="选择对象"
                  aria-pressed={!viewport.pan}
                  onClick={() => (chooseTool ?? viewport.setPan)(false)}
                >
                  <MousePointer2 size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="button"
                  aria-label="抓手工具"
                  title="拖动画布"
                  aria-pressed={viewport.pan}
                  onClick={() => (chooseTool ?? viewport.setPan)(true)}
                >
                  <Hand size={16} aria-hidden="true" />
                </button>
              </div>
              <div
                className="editor-tool-group"
                role="group"
                aria-label="视图缩放"
              >
                <button
                  type="button"
                  className="button"
                  aria-label="缩小"
                  title="缩小"
                  disabled={scale <= 0.5}
                  onClick={() =>
                    viewport.setZoom(clampEditorScale(scale - 0.15))
                  }
                >
                  <Minus size={16} aria-hidden="true" />
                </button>
                <output aria-label="缩放比例">
                  {Math.round(scale * 100)}%
                </output>
                <button
                  type="button"
                  className="button"
                  aria-label="放大"
                  title="放大"
                  disabled={scale >= 1.8}
                  onClick={() =>
                    viewport.setZoom(clampEditorScale(scale + 0.15))
                  }
                >
                  <Plus size={16} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="button"
                  aria-label="适配画布"
                  title="适配画布"
                  onClick={() => viewport.setZoom(null)}
                >
                  <LocateFixed size={16} aria-hidden="true" />
                </button>
              </div>
            </>
          )}
        </div>
        {actions && <div className="editor-actions">{actions}</div>}
      </header>
      <div className="editor-layout">
        <aside className="editor-outliner" aria-label={outliner.label}>
          {heading(outliner)}
          {outliner.content}
        </aside>
        <section className="editor-canvas" aria-label={canvas.label}>
          {heading(canvas)}
          {canvas.content}
        </section>
        <section className="editor-inspector" aria-label={inspector.label}>
          {heading(inspector)}
          <div className="editor-inspector-body">{inspector.content}</div>
        </section>
      </div>
      <footer className="editor-status">
        {issues.length ? (
          <details>
            <summary>试玩前需完成 {issues.length} 项</summary>
            <ul aria-label="试玩就绪检查">
              {issues.map(({ path, message }, index) => (
                <li key={index}>
                  {onIssue ? (
                    <button
                      className="text-button"
                      type="button"
                      onClick={() => onIssue(path)}
                    >
                      {message}
                    </button>
                  ) : (
                    message
                  )}
                </li>
              ))}
            </ul>
          </details>
        ) : (
          <span>可以试玩</span>
        )}
        <span>{selection}</span>
      </footer>
    </section>
  );
}
