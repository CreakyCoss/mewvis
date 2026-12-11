import { Swords, TowerControl, UserRound } from "lucide-react";
import { cellPosition } from "../fields";
import type { ComponentDefinition } from "../../../../core/components/types";

export const actor = {
  type: "actor",
  label: "单位",
  description: "摆放一个可以挂载行为的物体",
  icon: ({ figure }) => {
    if (figure === "tower") return TowerControl;
    if (figure === "creature") return Swords;
    return UserRound;
  },
  fields: [
    ...cellPosition,
    {
      key: "hideAtMinimum",
      label: "达到下限时隐藏",
      type: "attribute",
      default: "",
    },
    {
      key: "figure",
      label: "图标",
      type: "select",
      default: "pawn",
      options: { pawn: "棋子", tower: "塔楼", creature: "生物" },
    },
  ],
} as const satisfies ComponentDefinition;
