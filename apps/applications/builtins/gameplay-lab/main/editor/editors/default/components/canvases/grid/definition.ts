import { LayoutGrid } from "lucide-react";
import type { ComponentDefinition } from "../../../../../core/components/types";
import {
  number,
  type Point,
  type SceneNode,
} from "../../../../../core/scene/model";

export const gridDefinition = {
  type: "grid",
  label: "格子地图",
  description: "容纳格子、路径和单位",
  icon: () => LayoutGrid,
  fields: [
    {
      key: "background",
      label: "地图背景",
      type: "select",
      default: "plain",
      options: { plain: "纯色", riverbank: "河港（内置）" },
    },
    {
      key: "instructions",
      label: "试玩说明",
      type: "text",
      default: "",
      multiline: true,
    },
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

export function inGrid(grid: SceneNode, point: Point) {
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < number(grid.props, "width") &&
    point.y < number(grid.props, "height")
  );
}
