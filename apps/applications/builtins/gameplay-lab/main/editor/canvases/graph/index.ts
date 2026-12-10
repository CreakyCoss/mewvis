import type { CanvasDefinition } from "../types";
import { GraphCanvas } from "./GraphCanvas";

export const graphCanvas: CanvasDefinition = {
  id: "graph",
  View: GraphCanvas,
  summary: () => "节点图",
  hint: "拖动段落布局。在场景树中添加选项，设置目标即可连线。",
  placement: {
    nodeTypes: ["passage"],
    resolve(_, { x, y }) {
      if (
        typeof x !== "number" ||
        typeof y !== "number" ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      )
        return;
      return {
        x: Math.max(0, Math.min(2400, Math.round(x))),
        y: Math.max(0, Math.min(1600, Math.round(y))),
      };
    },
    initial(_, parent) {
      return {
        x: 24 + (parent.children.length % 3) * 204,
        y: 32 + Math.floor(parent.children.length / 3) * 132,
      };
    },
  },
};
