import { part } from "../editor/core/behaviors/resolve";
import { rulePresets } from "../editor/editors/default/behaviors/presets";
import type { EditorConfig } from "../editor/core/definition";
import {
  createRule,
  type BehaviorInstance,
  type Scene,
} from "../editor/core/scene/model";

const tileFactory =
  (createNode: EditorConfig["createNode"]) =>
  (id: string, name: string, x: number, y: number) =>
    createNode("tile", { id, name, props: { x, y } });

function board(
  { createNode, createScene, behaviors: { actions, events } }: EditorConfig,
  name = "河岸棋盘",
): Scene {
  const tile = tileFactory(createNode);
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
  const presetsByTile: Partial<Record<string, BehaviorInstance>> = {
    market: rulePresets.landingFee,
    pier: rulePresets.landingReward,
    mill: rulePresets.landingFee,
  };
  for (const plot of tiles) {
    const preset = presetsByTile[plot.id];
    if (preset) {
      const rule = createRule(preset, "adjust-on-arrival");
      rule.action.props.attribute = "funds";
      plot.behaviors.push(rule);
    }
  }
  return createScene(
    name,
    [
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
            attributes: { funds: 100 },
            behaviors: [
              createRule(
                {
                  event: part("command", events, { label: "掷骰" }),
                  conditions: [],
                  action: part("move-route", actions, {
                    route: "circuit",
                    minSteps: 1,
                    maxSteps: 6,
                    boundary: "wrap",
                  }),
                },
                "roll",
              ),
            ],
          }),
        ],
      }),
    ],
    [{ id: "funds", label: "资金", initial: 100, min: 0, max: 99999 }],
  );
}

function towerDefense(
  {
    createNode,
    createScene,
    behaviors: { actions, conditions, events },
  }: EditorConfig,
  name = "峡谷塔防",
): Scene {
  const tile = tileFactory(createNode);
  const path = Array.from({ length: 8 }, (_, x) =>
    tile(`trail-${x}`, `路径格 ${x + 1}`, x + 1, 3),
  );
  path[0].name = "入口";
  path[7].name = "出口";
  const advance = createRule(rulePresets.buttonAdvance, "advance");
  advance.event.props.label = "推进一格";
  advance.action.props.route = "trail";
  advance.conditions.push(
    part("number", conditions, {
      subject: "self",
      attribute: "life",
      operator: "gt",
      threshold: 0,
    }),
  );
  return createScene(
    name,
    [
      createNode("grid", {
        id: "valley",
        name: "峡谷地图",
        props: { width: 10, height: 7 },
        children: [
          createNode("route", {
            id: "trail",
            name: "行进路线",
            children: path,
          }),
          createNode("actor", {
            id: "creature",
            name: "闯入者",
            props: { figure: "creature", x: 1, y: 3, hideAtMinimum: "life" },
            attributes: { life: 3 },
            behaviors: [advance],
          }),
          createNode("actor", {
            id: "tower",
            name: "石塔",
            props: { figure: "tower", x: 4, y: 2 },
            behaviors: [
              createRule(
                {
                  event: part("arrived", events, { scope: "grid" }),
                  conditions: [
                    part("distance", conditions, {
                      operator: "lte",
                      threshold: 2,
                    }),
                  ],
                  action: part("adjust-number", actions, {
                    attribute: "life",
                    amount: -1,
                  }),
                },
                "hit",
              ),
            ],
          }),
        ],
      }),
    ],
    [{ id: "life", label: "生命", initial: 3, min: 0, max: 3 }],
  );
}

function adventure(
  { createNode, createScene, behaviors: { actions, events } }: EditorConfig,
  name = "雾灯渡口",
): Scene {
  return createScene(name, [
    createNode("graph", {
      id: "story",
      name: "渡口的选择",
      props: { entry: "jetty" },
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
              behaviors: [
                createRule(
                  {
                    event: part("command", events, { label: "" }),
                    conditions: [],
                    action: part("select-child", actions, {
                      container: "story",
                    }),
                  },
                  "choose",
                ),
              ],
            }),
            createNode("choice", {
              id: "walk-road",
              name: "沿石阶去塔楼",
              props: { target: "lighthouse" },
              behaviors: [
                createRule(
                  {
                    event: part("command", events, { label: "" }),
                    conditions: [],
                    action: part("select-child", actions, {
                      container: "story",
                    }),
                  },
                  "choose",
                ),
              ],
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

interface SceneTemplate {
  id: string;
  label: string;
  kind: string;
  editorId: string;
  create(config: EditorConfig, name?: string): Scene;
}

export const templates: readonly SceneTemplate[] = [
  {
    id: "board",
    label: "河岸棋盘",
    kind: "棋盘",
    editorId: "default",
    create: board,
  },
  {
    id: "tower-defense",
    label: "峡谷塔防",
    kind: "塔防",
    editorId: "default",
    create: towerDefense,
  },
  {
    id: "story",
    label: "雾灯渡口",
    kind: "文字冒险",
    editorId: "default",
    create: adventure,
  },
];
