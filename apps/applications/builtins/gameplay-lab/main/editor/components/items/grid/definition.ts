import type { ComponentDefinition } from "../../types";

export const gridDefinition = {
  type: "grid",
  label: "格子地图",
  description: "容纳格子、路径和单位",
  fields: [
    {
      key: "width",
      label: "列数",
      type: "number",
      default: 12,
      min: 3,
      max: 32,
    },
    {
      key: "height",
      label: "行数",
      type: "number",
      default: 8,
      min: 3,
      max: 32,
    },
  ],
} as const satisfies ComponentDefinition;
