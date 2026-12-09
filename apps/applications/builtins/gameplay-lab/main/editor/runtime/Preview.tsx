import { RotateCcw } from "lucide-react";
import { useState } from "react";
import { canvases } from "../canvases";
import { components } from "../components/catalog";
import { NodeIcon } from "../components/NodeIcon";
import { descendants, string, type Scene } from "../scene/model";
import { controls, createRun, runAction } from "./session";

export function Preview({
  scene,
  initialView,
}: {
  scene: Scene;
  initialView?: string;
}) {
  const [run, setRun] = useState(() => createRun(scene));
  const views = descendants(run.scene.root).filter(
    ({ type }) => components[type].canvas,
  );
  const [viewId, setView] = useState(initialView ?? views[0]?.id);
  const view = views.find(({ id }) => id === viewId) ?? views[0];
  if (!view)
    return (
      <main className="empty-view">
        <h2>场景中还没有画布</h2>
        <p>添加格子地图或剧情图，便可打开预览。</p>
      </main>
    );

  const Canvas = canvases[components[view.type].canvas!];
  const actions = controls(run, view);
  const current = view.children.find(
    ({ id }) => id === run.values[view.id].current,
  );
  const actors = descendants(view).filter(({ type }) => type === "actor");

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
              {views.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
          )}
        </header>
        {current ? (
          <article className="story-preview">
            <NodeIcon type="passage" size={24} />
            <h2>{current.name}</h2>
            <p>{string(current.props, "body")}</p>
            {!current.children.length && <strong>故事结束</strong>}
          </article>
        ) : (
          <Canvas node={view} values={run.values} />
        )}
      </section>
      <aside className="preview-controls" aria-label="试玩控制">
        <header className="panel-heading">
          <h2>试玩控制</h2>
        </header>
        <div className="preview-controls-content">
          <p role="status">{run.message}</p>
          {actors.map((actor) => {
            const values = run.values[actor.id];
            return (
              <div className="preview-actor" key={actor.id}>
                <NodeIcon type="actor" props={actor.props} />
                <span>{actor.name}</span>
                {typeof values.balance === "number" && (
                  <strong>资金 {values.balance}</strong>
                )}
                {typeof values.health === "number" && (
                  <strong>生命 {values.health}</strong>
                )}
              </div>
            );
          })}
          {actions.map((action) => (
            <button
              type="button"
              className="button primary"
              key={`${action.nodeId}:${action.behavior}:${action.id}`}
              disabled={action.disabled}
              onClick={() =>
                setRun((currentRun) => runAction(currentRun, action))
              }
            >
              {action.label}
            </button>
          ))}
          {!actions.length && !current && (
            <p className="plain-hint">挂载行为后，可以在这里操作场景。</p>
          )}
          <button
            type="button"
            className="button"
            onClick={() => setRun(createRun(scene))}
          >
            <RotateCcw size={16} /> 重新运行
          </button>
        </div>
      </aside>
    </main>
  );
}
