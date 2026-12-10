import {
  defaults,
  type Field,
  type SceneNode,
  type Values,
} from "../scene/model";

interface ComponentDefinition {
  label: string;
  description: string;
  children: readonly string[];
  fields: readonly Field[];
  canvas?: "grid" | "graph";
  placement?: "grid" | "graph";
  preview?: "selected-child";
}

function coordinate(key: string, label: string, max: number): Field {
  return { key, label, type: "number", default: 0, min: 0, max };
}

const cellPosition = [coordinate("x", "列", 31), coordinate("y", "行", 31)];

export const components: Record<string, ComponentDefinition> = {
  scene: {
    label: "场景",
    description: "编辑器的根节点",
    children: ["grid", "story"],
    fields: [],
  },
  grid: {
    label: "格子地图",
    description: "容纳格子、路径和单位",
    canvas: "grid",
    children: ["route", "tile", "actor"],
    fields: [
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
  },
  route: {
    label: "路径",
    description: "按子格子的顺序连接坐标",
    children: ["tile"],
    fields: [],
  },
  tile: {
    placement: "grid",
    label: "格子",
    description: "放在格子地图中，可作为路径的一步",
    children: [],
    fields: [
      ...cellPosition,
      {
        key: "surface",
        label: "地表",
        type: "select",
        default: "stone",
        options: { stone: "石板", grass: "草地", water: "水面" },
      },
    ],
  },
  actor: {
    placement: "grid",
    label: "单位",
    description: "摆放一个可以挂载行为的物体",
    children: [],
    fields: [
      ...cellPosition,
      {
        key: "hideAtMinimum",
        label: "达到下限时隐藏",
        type: "attribute",
        default: "",
        subject: "",
      },
      {
        key: "figure",
        label: "图标",
        type: "select",
        default: "pawn",
        options: { pawn: "棋子", tower: "塔楼", creature: "生物" },
      },
    ],
  },
  story: {
    label: "剧情图",
    description: "容纳段落与选项",
    canvas: "graph",
    preview: "selected-child",
    children: ["passage"],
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
  },
  passage: {
    placement: "graph",
    label: "段落",
    description: "正文及可以选择的出口",
    children: ["choice"],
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
  },
  choice: {
    label: "选项",
    description: "指定选择后进入的段落",
    children: [],
    fields: [
      {
        key: "target",
        label: "目标段落",
        type: "reference",
        default: "",
        nodeType: "passage",
        scope: "story",
      },
    ],
  },
};

export function createNode(
  type: string,
  options: {
    id?: string;
    name?: string;
    props?: Values;
    children?: SceneNode[];
    attributes?: SceneNode["attributes"];
    behaviors?: SceneNode["behaviors"];
  } = {},
): SceneNode {
  const definition = components[type];
  return {
    id: options.id ?? crypto.randomUUID(),
    type,
    name: options.name ?? definition.label,
    props: { ...defaults(definition.fields), ...options.props },
    attributes: options.attributes ?? {},
    behaviors: options.behaviors ?? [],
    children: options.children ?? [],
  };
}
