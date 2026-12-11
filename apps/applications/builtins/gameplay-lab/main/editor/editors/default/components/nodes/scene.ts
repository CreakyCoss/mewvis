import type { ComponentDefinition } from "../../../../core/components/types";

export const scene = {
  type: "scene",
  label: "场景",
  description: "编辑器的根节点",
  fields: [],
} as const satisfies ComponentDefinition;
