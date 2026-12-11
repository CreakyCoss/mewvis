import type { ComponentDefinition } from "../../types";

export const storyDefinition = {
  type: "story",
  label: "剧情图",
  description: "容纳段落与选项",
  fields: [
    {
      key: "entry",
      label: "起始段落",
      type: "reference",
      default: "",
      nodeType: "passage",
      scope: "story",
    },
  ],
} as const satisfies ComponentDefinition;
