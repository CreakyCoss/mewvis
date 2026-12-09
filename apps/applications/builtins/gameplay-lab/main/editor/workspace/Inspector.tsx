import { Activity, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { behaviors } from "../behaviors";
import { components } from "../components/catalog";
import { NodeIcon } from "../components/NodeIcon";
import {
  defaults,
  descendants,
  number,
  within,
  type Field,
  type Scene,
  type SceneNode,
  type Value,
  type Values,
} from "../scene/model";

function PropertyFields({
  fields,
  values,
  node,
  scene,
  update,
}: {
  fields: readonly Field[];
  values: Values;
  node: SceneNode;
  scene: Scene;
  update(key: string, value: Value): void;
}) {
  const grid = within(scene, node.id, "grid");
  return fields.map((field) => {
    const { key, label } = field;
    const value = values[key] ?? field.default;
    if (field.type === "number") {
      let { min, max } = field;
      const gridCoordinate =
        grid &&
        components[node.type].placement === "grid" &&
        (key === "x" || key === "y");
      const offset = gridCoordinate ? 1 : 0;
      if (gridCoordinate) {
        if (key === "x") max = number(grid.props, "width") - 1;
        if (key === "y") max = number(grid.props, "height") - 1;
      }
      if (node.type === "grid" && (key === "width" || key === "height")) {
        const axis = key === "width" ? "x" : "y";
        min = Math.max(
          min,
          ...descendants(node).map(({ props }) => number(props, axis) + 1),
        );
      }
      return (
        <label key={key} className="field">
          {label}
          <input
            aria-label={label}
            type="number"
            min={min + offset}
            max={max + offset}
            value={Number(value) + offset}
            onChange={(event) => {
              const next = event.target.valueAsNumber;
              if (Number.isInteger(next))
                update(key, Math.max(min, Math.min(max, next - offset)));
            }}
          />
        </label>
      );
    }
    if (field.type === "text") {
      return (
        <label key={key} className="field">
          {label}
          {field.multiline ? (
            <textarea
              aria-label={label}
              rows={4}
              value={String(value)}
              onChange={(event) => update(key, event.target.value)}
            />
          ) : (
            <input
              aria-label={label}
              value={String(value)}
              onChange={(event) => update(key, event.target.value)}
            />
          )}
        </label>
      );
    }

    const scope =
      field.type === "reference" && field.scope
        ? within(scene, node.id, field.scope)
        : scene.root;
    const options =
      field.type === "select"
        ? Object.entries(field.options)
        : scope
          ? descendants(scope)
              .filter(({ type }) => type === field.nodeType)
              .map(({ id, name }) => [id, name])
          : [];
    const current = options.some(([id]) => id === String(value))
      ? String(value)
      : "";
    return (
      <label key={key} className="field">
        {label}
        <select
          aria-label={label}
          value={current}
          onChange={(event) => update(key, event.target.value)}
        >
          {field.type === "reference" && <option value="">选择节点</option>}
          {options.map(([id, name]) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
    );
  });
}

export function Inspector({
  scene,
  node,
  change,
  remove,
}: {
  scene: Scene;
  node: SceneNode;
  change(edit: (draft: SceneNode) => void): void;
  remove(): void;
}) {
  const [adding, setAdding] = useState(false);
  const definition = components[node.type];
  const available = Object.entries(behaviors).filter(
    ([id, behavior]) =>
      behavior.accepts === node.type &&
      node.behaviors.every(({ type }) => type !== id),
  );
  return (
    <aside className="right-pane" aria-label="属性检查器">
      <header className="panel-heading">
        <h2>属性检查器</h2>
        {node.type !== "scene" && (
          <button
            type="button"
            className="icon-button"
            aria-label="删除选中节点"
            title="删除选中节点"
            onClick={remove}
          >
            <Trash2 size={15} />
          </button>
        )}
      </header>
      <div className="inspector-scroll">
        <div className="node-summary">
          <span className="summary-icon">
            <NodeIcon type={node.type} props={node.props} size={22} />
          </span>
          <div>
            <strong>{node.name || "未命名"}</strong>
            <span>{definition.label}</span>
          </div>
        </div>
        <section className="inspector-fields" aria-label="节点属性">
          <label className="field">
            名称
            <input
              value={node.name}
              maxLength={80}
              onChange={(event) => {
                const name = event.target.value;
                change((draft) => {
                  draft.name = name;
                });
              }}
            />
          </label>
          <PropertyFields
            fields={definition.fields}
            values={node.props}
            node={node}
            scene={scene}
            update={(key, value) =>
              change((draft) => {
                draft.props[key] = value;
              })
            }
          />
        </section>
        <section className="behavior-section" aria-label="挂载行为">
          <div className="behavior-heading">
            <h3>
              <Activity size={15} /> 行为
            </h3>
            {!!available.length && (
              <button
                type="button"
                className="icon-button"
                aria-label="添加行为"
                title="添加行为"
                onClick={() => setAdding(!adding)}
              >
                <Plus size={16} />
              </button>
            )}
          </div>
          {adding && !!available.length && (
            <label className="field">
              选择行为
              <select
                aria-label="选择行为"
                value=""
                onChange={(event) => {
                  const type = event.target.value;
                  if (!type) return;
                  change((draft) => {
                    draft.behaviors.push({
                      type,
                      props: defaults(behaviors[type].fields),
                    });
                  });
                  setAdding(false);
                }}
              >
                <option value="">选择要挂载的行为</option>
                {available.map(([id, { label }]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {node.behaviors.map(({ type, props }, index) => (
            <section key={type} className="behavior-card">
              <header>
                <h4>{behaviors[type].label}</h4>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`移除${behaviors[type].label}`}
                  title="移除行为"
                  onClick={() =>
                    change((draft) => {
                      draft.behaviors.splice(index, 1);
                    })
                  }
                >
                  <Trash2 size={14} />
                </button>
              </header>
              <PropertyFields
                fields={behaviors[type].fields}
                values={props}
                node={node}
                scene={scene}
                update={(key, value) =>
                  change((draft) => {
                    draft.behaviors[index].props[key] = value;
                  })
                }
              />
            </section>
          ))}
          {!node.behaviors.length && !adding && (
            <p className="plain-hint">当前节点没有挂载行为。</p>
          )}
        </section>
      </div>
    </aside>
  );
}
