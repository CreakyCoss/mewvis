import { useState } from "react";
import type {
  NumberField,
  NumberFieldDisplay,
} from "../../core/components/types";
import { referenceTargets } from "../../core/scene/references";
import {
  descendants,
  findNode,
  within,
  type Field,
  type Scene,
  type SceneNode,
  type Value,
  type Values,
} from "../../core/scene/model";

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
  nodeFields = fields,
  values,
  node,
  scene,
  numberField,
  update,
}: {
  fields: readonly Field[];
  nodeFields?: readonly Field[];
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

    let options: [string, string][];
    if (field.type === "select") {
      options = Object.entries(field.options);
    } else if (field.type === "property") {
      options = nodeFields
        .filter(({ type }) => type === field.valueType)
        .map(({ key, label }) => [key, label]);
    } else if (field.type === "attribute") {
      const { search, target } = field;
      const targetMatches =
        target && values[target.when.key] === target.when.value;
      const targetNode =
        targetMatches && findNode(scene, String(values[target.key] ?? ""));
      const scope = search?.scope && within(scene, node.id, search.scope);
      const searchMatches =
        search &&
        (!search.when || values[search.when.key] === search.when.value);
      const nodes = targetMatches
        ? targetNode
          ? [targetNode]
          : []
        : searchMatches
          ? descendants(scope || scene.root)
          : [node];
      options = scene.attributes
        .filter(({ id }) =>
          nodes.some((candidate) => Object.hasOwn(candidate.attributes, id)),
        )
        .map(({ id, label }) => [id, label]);
    } else {
      options = referenceTargets(scene, node, field).map(({ id, name }) => [
        id,
        name,
      ]);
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
