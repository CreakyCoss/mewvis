import { behaviors } from "../behaviors";
import { createNode } from "../components/catalog";
import {
  defaults,
  type Scene,
  type SceneNode,
  type Values,
} from "../scene/model";

const behavior = (type: string, props: Values = {}) => ({
  type,
  props: { ...defaults(behaviors[type].fields), ...props },
});

const tile = (id: string, name: string, x: number, y: number) =>
  createNode("tile", { id, name, props: { x, y } });

function scene(name: string, children: SceneNode[] = []): Scene {
  return {
    version: 1,
    root: createNode("scene", { id: "root", name, children }),
  };
}

export const blankScene = () => scene("空白场景");

function board(): Scene {
  const tiles = [
    tile("start", "起点", 2, 2),
    tile("park", "公园", 3, 2),
    tile("market", "集市", 4, 2),
    tile("lodge", "旅店", 5, 2),
    tile("station", "车站", 6, 2),
    tile("pier", "码头", 7, 2),
    tile("road-1", "沿河路", 7, 3),
    tile("road-2", "桥头", 7, 4),
    tile("road-3", "河岸", 7, 5),
    tile("square", "广场", 6, 5),
    tile("garden", "花园", 5, 5),
    tile("mill", "磨坊", 4, 5),
    tile("road-4", "石板路", 3, 5),
    tile("road-5", "林间道", 2, 5),
    tile("road-6", "小径", 2, 4),
    tile("road-7", "入口", 2, 3),
  ];
  for (const plot of tiles.filter(({ id }) =>
    ["market", "pier", "mill"].includes(id),
  )) {
    plot.behaviors.push(behavior("toll"));
  }
  return scene("河岸棋盘", [
    createNode("grid", {
      id: "board",
      name: "河岸地图",
      props: { width: 10, height: 8 },
      children: [
        createNode("route", {
          id: "circuit",
          name: "环形路线",
          children: tiles,
        }),
        createNode("actor", {
          id: "pawn",
          name: "探路棋子",
          props: { x: 2, y: 2 },
          behaviors: [behavior("roll-route", { route: "circuit" })],
        }),
      ],
    }),
  ]);
}

function towerDefense(): Scene {
  const path = Array.from({ length: 8 }, (_, x) =>
    tile(`trail-${x}`, `路径格 ${x + 1}`, x + 1, 3),
  );
  path[0].name = "入口";
  path[7].name = "出口";
  return scene("峡谷塔防", [
    createNode("grid", {
      id: "valley",
      name: "峡谷地图",
      props: { width: 10, height: 7 },
      children: [
        createNode("route", { id: "trail", name: "行进路线", children: path }),
        createNode("actor", {
          id: "creature",
          name: "闯入者",
          props: { figure: "creature", x: 1, y: 3 },
          behaviors: [behavior("follow-route", { route: "trail" })],
        }),
        createNode("actor", {
          id: "tower",
          name: "石塔",
          props: { figure: "tower", x: 4, y: 2 },
          behaviors: [behavior("attack")],
        }),
      ],
    }),
  ]);
}

function adventure(): Scene {
  return scene("雾灯渡口", [
    createNode("story", {
      id: "story",
      name: "渡口的选择",
      behaviors: [behavior("branches", { start: "jetty" })],
      children: [
        createNode("passage", {
          id: "jetty",
          name: "雾中的码头",
          props: {
            x: 56,
            y: 170,
            body: "天色渐暗。渡口一盏灯也没有，只有船夫提着一小盏油灯。远处的塔楼亮着窗，像是在等人。",
          },
          children: [
            createNode("choice", {
              id: "board-boat",
              name: "登上渡船",
              props: { target: "ferry" },
            }),
            createNode("choice", {
              id: "walk-road",
              name: "沿石阶去塔楼",
              props: { target: "lighthouse" },
            }),
          ],
        }),
        createNode("passage", {
          id: "ferry",
          name: "最后一班船",
          props: {
            x: 336,
            y: 80,
            body: "船夫把灯挂上船头。你看见薄雾裂开，彼岸显露出一排温暖的灯火。",
          },
        }),
        createNode("passage", {
          id: "lighthouse",
          name: "山上的灯",
          props: {
            x: 336,
            y: 262,
            body: "你推开塔楼的门，守灯人递来一把钥匙。今晚，这盏灯由你照看。",
          },
        }),
      ],
    }),
  ]);
}

export const templates = [
  { id: "board", label: "河岸棋盘", kind: "棋盘", create: board },
  {
    id: "tower-defense",
    label: "峡谷塔防",
    kind: "塔防",
    create: towerDefense,
  },
  { id: "story", label: "雾灯渡口", kind: "文字冒险", create: adventure },
];
