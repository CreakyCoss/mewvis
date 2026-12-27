import { GitFork } from "lucide-react";
import type { ComponentDefinition } from "../../../../../core/components/types";

export const graphDefinition = {
  type: "graph",
  label: "节点图",
  description: "通过节点和连线组织流程",
  icon: () => GitFork,
  fields: [
    {
      key: "entry",
      label: "起始节点",
      type: "reference",
      default: "",
      scope: "graph",
      directChildren: true,
    },
  ],
} as const satisfies ComponentDefinition;
