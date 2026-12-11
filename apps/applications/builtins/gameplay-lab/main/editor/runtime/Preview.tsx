import { RotateCcw } from "lucide-react";
import { useState } from "react";
import type { BehaviorRegistry } from "../behaviors/registry";
import { NodeIcon } from "../components/NodeIcon";
import type { ComponentRegistry } from "../components/registry";
import { descendants, type Scene } from "../scene/model";
import {
  canvasValues,
  controls,
  createRun,
  numberDisplays,
  runAction,
} from "./session";

export function Preview({
  scene,
  initialView,
  registry,
  behaviors,
}: {
  scene: Scene;
  initialView?: string;
  registry: ComponentRegistry;
  behaviors: BehaviorRegistry;
}) {
  const [run, setRun] = useState(() => createRun(scene, behaviors));
  const views = descendants(run.scene.root).flatMap((node) => {
    const component = registry.components[node.type];
    return component?.editor
      ? [{ node, editor: component.editor, preview: component.preview }]
      : [];
  });
  const [viewId, setView] = useState(initialView ?? views[0]?.node.id);
  const selected = views.find(({ node }) => node.id === viewId) ?? views[0];
  if (!selected)
    return (
      <main className="empty-view">
        <h2>场景中还没有画布</h2>
        <p>添加画布节点后，便可打开预览。</p>
      </main>
    );

  const { node: view, editor, preview } = selected;
  const View = editor.View;
  const current = preview?.current(run, view);
  const CurrentView = preview?.View;
  const actions = controls(run, view, current);
  const nodes = descendants(view)
    .map((node) => ({ node, numbers: numberDisplays(run, node) }))
    .filter(({ numbers }) => numbers.length);

  return (
    <main className="preview-layout">
      <section className="preview-space" aria-label="试玩画面">
        <header className="canvas-heading">
          <div>
            <h2>{view.name}</h2>
            <span>运行预览</span>
          </div>
          {views.length > 1 && (
            <select
              aria-label="试玩视图"
              value={view.id}
              onChange={(event) => setView(event.target.value)}
            >
              {views.map(({ node: { id, name } }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </header>
        {current && CurrentView ? (
          <CurrentView node={current} />
        ) : (
          <View node={view} values={canvasValues(run, view)} />
        )}
      </section>
      <aside className="preview-controls" aria-label="试玩控制">
        <header className="panel-heading">
          <h2>试玩控制</h2>
        </header>
        <div className="preview-controls-content">
          <p role="status">{run.message}</p>
          {nodes.map(({ node, numbers }) => (
            <div className="preview-actor" key={node.id}>
              <NodeIcon type={node.type} props={node.props} />
              <span>{node.name}</span>
              {numbers.map(({ id, label, value }) => (
                <strong key={id}>
                  {label} {value}
                </strong>
              ))}
            </div>
          ))}
          {actions.map((action) => (
            <button
              type="button"
              className="button primary"
              key={`${action.nodeId}:${action.id}`}
              disabled={action.disabled}
              onClick={() =>
                setRun((currentRun) => runAction(currentRun, action))
              }
            >
              {action.label}
            </button>
          ))}
          {!actions.length && !current && (
            <p className="plain-hint">配置操作规则后，可以在这里操作场景。</p>
          )}
          <button
            type="button"
            className="button"
            onClick={() => setRun(createRun(scene, behaviors))}
          >
            <RotateCcw size={16} /> 重新运行
          </button>
        </div>
      </aside>
    </main>
  );
}
