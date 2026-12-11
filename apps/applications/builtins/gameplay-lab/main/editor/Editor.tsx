import {
  ArrowLeft,
  Box,
  ChevronRight,
  Layers3,
  Play,
  Redo2,
  Undo2,
  X,
} from "lucide-react";
import { useState } from "react";
import { NodeIcon } from "./components/NodeIcon";
import { editorForNode, type ComponentRegistry } from "./components/registry";
import type { NodeDrop } from "./components/types";
import { defaultEditorConfig, type EditorConfig } from "./definition";
import { Preview } from "./runtime/Preview";
import {
  addNode,
  editableView,
  editNode,
  moveNode,
  parentFor,
  removeNode,
} from "./scene/edit";
import {
  descendants,
  findNode,
  type NumberAttribute,
  type Scene,
  type SceneNode,
} from "./scene/model";
import { Inspector } from "./workspace/Inspector";
import { Palette } from "./workspace/Palette";
import { SceneTree } from "./workspace/SceneTree";
import type { DragItem } from "./workspace/drag";
import "./styles.css";

interface Revision {
  scene: Scene;
  selected: string;
}

function initial(scene: Scene, registry: ComponentRegistry): Revision {
  const node = descendants(scene.root).find(
    (item) =>
      registry.components[item.type]?.preview ||
      (item.type === "actor" && item.behaviors.length > 0),
  );
  return { scene, selected: node?.id ?? scene.root.id };
}

export function Editor({
  close,
  config = defaultEditorConfig,
}: {
  close(): void;
  config?: EditorConfig;
}) {
  const { components: registry, behaviors, templates } = config;
  const firstTemplate = templates[0];
  const [history, setHistory] = useState(() => ({
    current: initial(
      firstTemplate?.create(config) ?? config.createScene("空白场景"),
      registry,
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
  const editor = view && editorForNode(registry, view);
  const View = editor?.View;

  function load(id: string, scene: Scene) {
    setPreset(id);
    setHistory({ current: initial(scene, registry), past: [], future: [] });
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
          <h1>场景编辑器</h1>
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
        <Preview
          scene={scene}
          initialView={view?.id}
          registry={registry}
          behaviors={behaviors}
        />
      ) : (
        <>
          <nav className="preset-bar" aria-label="场景预设">
            <span>场景预设</span>
            {templates.map(({ id, kind, create }) => (
              <button
                key={id}
                type="button"
                className="preset-button"
                aria-pressed={preset === id}
                onClick={() => load(id, create(config))}
              >
                {kind}
              </button>
            ))}
            <button
              type="button"
              className="preset-button"
              aria-pressed={preset === ""}
              onClick={() => load("", config.createScene("空白场景"))}
            >
              空白场景
            </button>
          </nav>
          <main className="workspace">
            <aside className="left-pane">
              <section className="tree-pane" aria-label="场景树">
                <header className="panel-heading">
                  <h2>场景树</h2>
                  <Box size={15} aria-hidden="true" />
                </header>
                <ul className="scene-tree" key={preset}>
                  <SceneTree
                    node={scene.root}
                    selected={selected}
                    select={select}
                  />
                </ul>
              </section>
              <Palette
                scene={scene}
                selected={selected}
                view={view}
                registry={registry}
                add={add}
              />
            </aside>
            <section className="work-area" aria-label="画布">
              <header className="canvas-heading">
                <div>
                  <NodeIcon type={view?.type ?? "scene"} size={18} />
                  <h2>{view?.name ?? "场景画布"}</h2>
                </div>
                {view && editor && (
                  <span className="canvas-type">{editor.summary(view)}</span>
                )}
              </header>
              <div className="canvas-frame">
                {View && view ? (
                  <View
                    key={view.id}
                    node={view}
                    selected={selected}
                    select={select}
                    drop={(item, position) =>
                      drop(item, { viewId: view.id, position })
                    }
                  />
                ) : (
                  <div className="empty-view">
                    <NodeIcon type="scene" size={32} />
                    <h2>搭建你的场景</h2>
                    <p>先添加一个场景组件，再摆放内容。</p>
                    <div>
                      {Object.values(registry.components).map((component) =>
                        component?.editor &&
                        parentFor(scene, selected, component.type, registry) ? (
                          <button
                            key={component.type}
                            type="button"
                            className="button"
                            onClick={() => add(component.type)}
                          >
                            添加{component.label}
                          </button>
                        ) : null,
                      )}
                    </div>
                  </div>
                )}
              </div>
              <footer className="canvas-footer" role="status">
                <span>{message || editor?.hint}</span>
                <span>{descendants(scene.root).length} 个节点</span>
              </footer>
            </section>
            <Inspector
              key={selection.id}
              scene={scene}
              node={selection}
              registry={registry}
              behaviors={behaviors}
              change={change}
              changeAttributes={changeAttributes}
              remove={remove}
            />
          </main>
        </>
      )}
    </div>
  );
}
