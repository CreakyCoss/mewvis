import type { IntegerField } from "../../game-design/structures/fields";

export function IntegerInput({
  label,
  min,
  max,
  value,
  change,
}: {
  label: string;
  min: number;
  max: number;
  value: number | "";
  change(value: number): void;
}) {
  return (
    <input
      aria-label={label}
      type="number"
      min={min}
      max={max}
      value={value}
      onChange={(event) => {
        const next = Math.trunc(Number(event.target.value) || 0);
        change(Math.max(min, Math.min(max, next)));
      }}
    />
  );
}

export function IntegerFields<Key extends string>({
  fields,
  values,
  namePrefix,
  change,
}: {
  fields: readonly IntegerField<Key>[];
  values: Record<Key, number>;
  namePrefix: string;
  change(key: Key, value: number): void;
}) {
  return fields.map(({ key, label, accessibleName, min, max }) => (
    <label className="form-field" key={key}>
      {label}
      <IntegerInput
        label={namePrefix + accessibleName}
        min={min}
        max={max}
        value={values[key]}
        change={(value) => change(key, value)}
      />
    </label>
  ));
}
