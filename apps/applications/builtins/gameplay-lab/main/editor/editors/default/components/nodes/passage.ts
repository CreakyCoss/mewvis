import { ScrollText } from "lucide-react";
import { coordinate } from "../fields";
import type { ComponentDefinition } from "../../../../core/components/types";

export const passage = {
  type: "passage",
  label: "段落",
  description: "正文及可以选择的出口",
  icon: () => ScrollText,
  fields: [
    coordinate("x", "横向位置", 2400),
    coordinate("y", "纵向位置", 1600),
    {
      key: "body",
      label: "正文",
      type: "text",
      default: "",
      multiline: true,
    },
  ],
} as const satisfies ComponentDefinition;
