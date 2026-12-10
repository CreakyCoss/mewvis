import { useState } from "react";
import { components } from "../components/catalog";
import {
  descendants,
  number,
  within,
  type Field,
  type Scene,
  type SceneNode,
  type Value,
  type Values,
} from "../scene/model";

export function NumberInput({
  label,
  value,
  min,
  max,
  update,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  update(value: number): void;
}) {
  const [incomplete, setIncomplete] = useState(false);
  return (
    <input
      aria-label={label}
      type="number"
      min={min}
      max={max}
      value={incomplete ? "" : value}
      onChange={(event) => {
        const next = event.target.valueAsNumber;
        if (!Number.isInteger(next)) {
          setIncomplete(true);
          return;
        }
        setIncomplete(false);
        update(Math.max(min, Math.min(max, next)));
      }}
      onBlur={() => setIncomplete(false)}
    />
  );
}

export function PropertyFields({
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
          <NumberInput
            label={label}
            min={min + offset}
            max={max + offset}
            value={Number(value) + offset}
            update={(next) => update(key, next - offset)}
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
    let options: [string, string][];
    if (field.type === "select") {
      options = Object.entries(field.options);
    } else if (field.type === "property") {
      options = components[node.type].fields
        .filter(({ type }) => type === field.valueType)
        .map(({ key, label }) => [key, label]);
    } else if (field.type === "attribute") {
      const nodes =
        values[field.subject] === "actor"
          ? descendants(grid ?? scene.root)
          : [node];
      options = scene.attributes
        .filter(({ id }) =>
          nodes.some((candidate) => Object.hasOwn(candidate.attributes, id)),
        )
        .map(({ id, label }) => [id, label]);
    } else {
      options = scope
        ? descendants(scope)
            .filter(({ type }) => !field.nodeType || type === field.nodeType)
            .map(({ id, name }) => [id, name])
        : [];
    }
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
          {field.type !== "select" && <option value="">请选择</option>}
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
