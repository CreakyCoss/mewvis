import {
  ArrowLeft,
  ChevronRight,
  Layers3,
  Play,
  Redo2,
  Undo2,
  X,
} from "lucide-react";
import { useState } from "react";
import type { DragItem, NodeDrop } from "../core/components/types";
import type { EditorConfig, SceneTemplate } from "../core/definition";
import {
  addNode,
  editableView,
  editNode,
  moveNode,
  removeNode,
} from "../core/scene/edit";
import {
  descendants,
  findNode,
  type NumberAttribute,
  type Scene,
  type SceneNode,
} from "../core/scene/model";
import { EditorPage } from "./EditorPage";
import { PreviewHost } from "./PreviewHost";
import type { EditorRegistration, RulePresetOption } from "./types";

interface Revision {
  scene: Scene;
  selected: string;
}

function initial(
  scene: Scene,
  { components, behaviors }: EditorConfig,
): Revision {
  const node = descendants(scene.root).find(
    (item) =>
      components.components[item.type]?.preview ||
      item.behaviors.some((rule) => behaviors.events[rule.event.type]?.control),
  );
  return { scene, selected: node?.id ?? scene.root.id };
}

export function EditorHost({
  close,
  label,
  config,
  pages,
  rulePresets = [],
}: {
  close(): void;
  label: string;
  config: EditorConfig;
  pages?: EditorRegistration["pages"];
  rulePresets?: readonly RulePresetOption[];
}) {
  const { components: registry, behaviors, templates } = config;
  const firstTemplate = templates[0];
  const [history, setHistory] = useState(() => ({
    current: initial(
      firstTemplate?.create(config) ?? config.createScene("空白场景"),
      config,
    ),
    past: [] as Revision[],
    future: [] as Revision[],
  }));
  const [preset, setPreset] = useState(firstTemplate?.id ?? "");
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState("");
  const { current, past, future } = history;
  const { scene, selected } = current;
  const selection = findNode(scene, selected) ?? scene.root;
  const view = editableView(scene, selected, registry);
  const EditPage = pages?.Editor ?? EditorPage;

  function loadTemplate(template?: SceneTemplate) {
    const next = template?.create(config) ?? config.createScene("空白场景");
    setPreset(template?.id ?? "");
    setHistory({ current: initial(next, config), past: [], future: [] });
    setMessage("");
  }

  function select(id: string) {
    setHistory((state) => ({
      ...state,
      current: { ...state.current, selected: id },
    }));
    setMessage("");
  }

  function commit(next: Scene, nextSelected = selected) {
    setHistory((state) => ({
      current: { scene: next, selected: nextSelected },
      past: [...state.past, state.current].slice(-50),
      future: [],
    }));
    setMessage("");
  }

  function add(type: string, target?: NodeDrop) {
    const next = structuredClone(scene);
    const id = addNode(next, selected, type, registry, target);
    if (id) commit(next, id);
    else setMessage("请将组件放到兼容的画布位置，或先在场景树中选中它的容器。");
  }

  function drop(item: DragItem, target: NodeDrop) {
    if ("type" in item) return add(item.type, target);
    const next = structuredClone(scene);
    if (moveNode(next, item.id, registry, target)) commit(next, item.id);
    else setMessage("这个节点无法移动到该位置。");
  }

  function change(edit: (node: SceneNode) => void) {
    const next = structuredClone(scene);
    editNode(next, selection.id, edit);
    commit(next, selection.id);
  }

  function changeAttributes(edit: (draft: NumberAttribute[]) => void) {
    const next = structuredClone(scene);
    edit(next.attributes);
    commit(next, selection.id);
  }

  function remove() {
    const next = structuredClone(scene);
    const parent = removeNode(next, selection.id);
    if (parent) commit(next, parent);
  }

  function undo() {
    const previous = past.at(-1);
    if (previous)
      setHistory({
        current: previous,
        past: past.slice(0, -1),
        future: [current, ...future],
      });
    setMessage("");
  }

  function redo() {
    if (future.length)
      setHistory({
        current: future[0],
        past: [...past, current],
        future: future.slice(1),
      });
    setMessage("");
  }

  return (
    <div
      className="scene-editor-root editor"
      onKeyDown={(event) => {
        if (
          preview ||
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
          <h1>{label}</h1>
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
                className="button primary"
                disabled={!view && !pages?.Preview}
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
        <PreviewHost
          scene={scene}
          initialView={view?.id}
          registry={registry}
          behaviors={behaviors}
          Page={pages?.Preview}
        />
      ) : (
        <EditPage
          config={config}
          scene={scene}
          selected={selected}
          view={view}
          preset={preset}
          message={message}
          rulePresets={rulePresets}
          loadTemplate={loadTemplate}
          select={select}
          add={add}
          drop={drop}
          change={change}
          changeAttributes={changeAttributes}
          remove={remove}
        />
      )}
    </div>
  );
}
