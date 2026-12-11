import type { ComponentDefinition } from "../../../../core/components/types";

export const route = {
  type: "route",
  label: "路径",
  description: "按子格子的顺序连接坐标",
  fields: [],
} as const satisfies ComponentDefinition;
