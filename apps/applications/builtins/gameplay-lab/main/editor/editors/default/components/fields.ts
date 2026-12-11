import type { Field } from "../../../core/scene/model";

export function coordinate(key: string, label: string, max: number): Field {
  return { key, label, type: "number", default: 0, min: 0, max };
}

export const cellPosition = [
  coordinate("x", "列", 31),
  coordinate("y", "行", 31),
];
