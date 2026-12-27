import { RotateCcw } from "lucide-react";
import { useState } from "react";
import {
  canvasValues,
  controls,
  numberDisplays,
} from "../../core/runtime/session";
import { descendants, type SceneNode } from "../../core/scene/model";
import type { RuntimeEvent } from "../../core/behaviors/contracts";
import type { ComponentRegistry } from "../../core/components/registry";
import type { Control, Run } from "../../core/runtime/session";
import { NodeIcon, resolveIcon } from "../NodeIcon";

export function PreviewPage({
  run,
  initialView,
  registry,
  play,
  dispatch,
  restart,
}: {
  run: Run;
  registry: ComponentRegistry;
  initialView?: string;
  play(control: Control): void;
  dispatch(event: RuntimeEvent): void;
  restart(): void;
}) {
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
  const iconFor = (node: SceneNode) =>
    resolveIcon(registry.components[node.type], node.props);
  const values = canvasValues(run, view);
  const actions = controls(run, view, current);
  const nodes = descendants(view)
    .map((node) => ({ node, numbers: numberDisplays(run, node) }))
    .filter(({ numbers }) => numbers.length);
  const primary = nodes.filter(
    ({ node }) =>
      node.id === view.id ||
      run.rules.get(node.id)?.some(({ event }) => event.definition.control),
  );
  const visibleStats = primary.length ? primary : nodes.slice(0, 1);
  const secondaryStats = nodes.filter((entry) => !visibleStats.includes(entry));
  const renderStats = ({ node, numbers }: (typeof nodes)[number]) => (
    <section className="preview-values" key={node.id}>
      <h3>
        <NodeIcon
          definition={registry.components[node.type]}
          props={node.props}
        />
        {node.name}
      </h3>
      <dl>
        {numbers.map(({ id, label, value }) => (
          <div key={id}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );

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
          <CurrentView node={current} dispatch={dispatch} iconFor={iconFor} />
        ) : (
          <View
            node={view}
            dispatch={dispatch}
            iconFor={iconFor}
            playback={{ run, actions }}
            values={editor.previewValues?.(run, values) ?? values}
          />
        )}
      </section>
      <aside className="preview-controls" aria-label="试玩控制">
        <header className="panel-heading">
          <h2>试玩控制</h2>
        </header>
        <div className="preview-controls-content">
          {visibleStats.map(renderStats)}
          {actions.map((action) => (
            <button
              type="button"
              className="button primary"
              key={`${action.nodeId}:${action.id}`}
              disabled={action.disabled}
              onClick={() => play(action)}
            >
              {action.label}
            </button>
          ))}
          {!actions.length && !current && !run.result && (
            <p className="plain-hint">配置操作规则后，可以在这里操作场景。</p>
          )}
          <div
            className="preview-feedback"
            role="status"
            data-outcome={run.result?.outcome}
          >
            {run.result ||
            (!run.reports.length && run.message !== "试玩已开始。") ? (
              <p>{run.message}</p>
            ) : null}
            {!!run.reports.length && (
              <ol aria-label="本次操作">
                {run.reports.map((message, index) => (
                  <li key={`${index}:${message}`}>{message}</li>
                ))}
              </ol>
            )}
          </div>
          {!!secondaryStats.length && (
            <details className="preview-extra-values">
              <summary>更多场景数值</summary>
              {secondaryStats.map(renderStats)}
            </details>
          )}
          <button type="button" className="button" onClick={restart}>
            <RotateCcw size={16} /> 重新运行
          </button>
        </div>
      </aside>
    </main>
  );
}
