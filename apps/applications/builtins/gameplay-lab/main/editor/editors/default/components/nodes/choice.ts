import { Flag } from "lucide-react";
import type { ComponentDefinition } from "../../../../core/components/types";

export const choice = {
  type: "choice",
  label: "选项",
  description: "指定选择后进入的段落",
  icon: () => Flag,
  fields: [
    {
      key: "target",
      label: "目标段落",
      type: "reference",
      default: "",
      nodeType: "passage",
      scope: "graph",
      directChildren: true,
    },
  ],
} as const satisfies ComponentDefinition;
