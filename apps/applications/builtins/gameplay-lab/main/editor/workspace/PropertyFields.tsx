import { useState } from "react";
import { componentRegistry } from "../components/registry";
import type { NumberField, NumberFieldDisplay } from "../components/types";
import {
  descendants,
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
  numberField,
  update,
}: {
  fields: readonly Field[];
  values: Values;
  node: SceneNode;
  scene: Scene;
  numberField?(field: NumberField): NumberFieldDisplay | undefined;
  update(key: string, value: Value): void;
}) {
  return fields.map((field) => {
    const { key, label } = field;
    const value = values[key] ?? field.default;
    if (field.type === "number") {
      const display = numberField?.(field);
      const min = display?.min ?? field.min;
      const max = display?.max ?? field.max;
      const offset = display?.offset ?? 0;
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
      (field.type === "reference" || field.type === "attribute") && field.scope
        ? within(scene, node.id, field.scope)
        : scene.root;
    let options: [string, string][];
    if (field.type === "select") {
      options = Object.entries(field.options);
    } else if (field.type === "property") {
      options = (componentRegistry.components[node.type]?.fields ?? [])
        .filter(({ type }) => type === field.valueType)
        .map(({ key, label }) => [key, label]);
    } else if (field.type === "attribute") {
      const nodes =
        values[field.subject] === "actor"
          ? descendants(scope ?? scene.root)
          : [node];
      options = scene.attributes
        .filter(({ id }) =>
          nodes.some((candidate) => Object.hasOwn(candidate.attributes, id)),
        )
        .map(({ id, label }) => [id, label]);
    } else {
      const candidates = scope
        ? field.directChildren
          ? scope.children
          : descendants(scope)
        : [];
      options = candidates
        .filter(({ type }) => !field.nodeType || type === field.nodeType)
        .map(({ id, name }) => [id, name]);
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
