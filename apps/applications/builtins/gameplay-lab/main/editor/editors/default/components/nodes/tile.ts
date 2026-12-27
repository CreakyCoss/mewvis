import { Grid2X2 } from "lucide-react";
import { cellPosition } from "../fields";
import type { ComponentDefinition } from "../../../../core/components/types";

export const tile = {
  type: "tile",
  label: "格子",
  description: "放在格子地图中，可作为路径的一步",
  icon: () => Grid2X2,
  fields: [
    ...cellPosition,
    { key: "marker", label: "格子标记", type: "text", default: "" },
    {
      key: "description",
      label: "地块说明",
      type: "text",
      default: "",
      multiline: true,
    },
    {
      key: "surface",
      label: "地表",
      type: "select",
      default: "stone",
      options: { stone: "石板", grass: "草地", water: "水面" },
    },
  ],
} as const satisfies ComponentDefinition;
