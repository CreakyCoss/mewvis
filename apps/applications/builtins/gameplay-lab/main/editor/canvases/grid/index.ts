import { descendants, inGrid, number } from "../../scene/model";
import type { CanvasDefinition } from "../types";
import { GridCanvas } from "./GridCanvas";

const placedTypes = ["tile", "actor"];

export const gridCanvas: CanvasDefinition = {
  id: "grid",
  View: GridCanvas,
  summary: ({ props }) =>
    `格子 · ${number(props, "width")} × ${number(props, "height")}`,
  hint: "拖入组件后可在右侧调整属性，或为节点配置规则。",
  placement: {
    nodeTypes: placedTypes,
    resolve(view, { x, y }) {
      if (typeof x !== "number" || typeof y !== "number") return;
      if (
        Number.isInteger(x) &&
        Number.isInteger(y) &&
        inGrid(view, { x, y })
      ) {
        return { x, y };
      }
    },
  },
  numberField(view, node, field) {
    if (
      node.id === view.id &&
      (field.key === "width" || field.key === "height")
    ) {
      const axis = field.key === "width" ? "x" : "y";
      return {
        min: Math.max(
          field.min,
          ...descendants(node).map(({ props }) => number(props, axis) + 1),
        ),
      };
    }
    if (
      placedTypes.includes(node.type) &&
      (field.key === "x" || field.key === "y")
    ) {
      return {
        max: number(view.props, field.key === "x" ? "width" : "height") - 1,
        offset: 1,
      };
    }
  },
};
