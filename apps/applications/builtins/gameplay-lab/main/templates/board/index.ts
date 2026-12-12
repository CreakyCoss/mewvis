import type { EditorConfig } from "../../editor/core/definition";
import {
  createRule,
  type BehaviorInstance,
  type Scene,
} from "../../editor/core/scene/model";
import { rulePresets } from "../../editor/editors/default/behaviors/presets";
import { templateRules } from "../rules";

const startingFunds = 100;
const startingTurns = 10;
const goalFunds = 140;
const goalSeals = 2;
const carefulMoveCost = 5;

const spaces = [
  {
    id: "start",
    name: "行会驿站 · 资金 +15",
    x: 2,
    y: 2,
    marker: "起",
    funds: 15,
  },
  { id: "park", name: "公园", x: 3, y: 2 },
  { id: "market", name: "集市摊位费 · 资金 −10", x: 4, y: 2, marker: "−10" },
  {
    id: "lodge",
    name: "旅店补给 · 资金 −12",
    x: 5,
    y: 2,
    marker: "−12",
    funds: -12,
  },
  {
    id: "station",
    name: "行会车站 · 凭证 +1",
    x: 6,
    y: 2,
    marker: "凭",
    seals: 1,
  },
  {
    id: "pier",
    name: "码头交货 · 资金 +20，凭证 +1",
    x: 7,
    y: 2,
    marker: "交货",
    seals: 1,
  },
  {
    id: "road-1",
    name: "积水路段 · 资金 −8",
    x: 7,
    y: 3,
    marker: "−8",
    funds: -8,
  },
  {
    id: "road-2",
    name: "桥头订单 · 资金 +28",
    x: 7,
    y: 4,
    marker: "+28",
    funds: 28,
  },
  {
    id: "road-3",
    name: "河岸关税 · 资金 −18",
    x: 7,
    y: 5,
    marker: "−18",
    funds: -18,
  },
  {
    id: "square",
    name: "广场商会 · 资金 +24，凭证 +1",
    x: 6,
    y: 5,
    marker: "商会",
    funds: 24,
    seals: 1,
  },
  {
    id: "garden",
    name: "花园货摊 · 资金 +8",
    x: 5,
    y: 5,
    marker: "+8",
    funds: 8,
  },
  { id: "mill", name: "磨坊过路费 · 资金 −10", x: 4, y: 5, marker: "−10" },
  {
    id: "road-4",
    name: "石板工坊 · 资金 +18",
    x: 3,
    y: 5,
    marker: "+18",
    funds: 18,
  },
  { id: "road-5", name: "林间道", x: 2, y: 5 },
  {
    id: "road-6",
    name: "茶棚验货 · 凭证 +1",
    x: 2,
    y: 4,
    marker: "凭",
    seals: 1,
  },
  {
    id: "road-7",
    name: "城门通行费 · 资金 −6",
    x: 2,
    y: 3,
    marker: "−6",
    funds: -6,
  },
];

export function createBoard(
  { createNode, createScene, behaviors }: EditorConfig,
  name = "河岸棋盘",
): Scene {
  const {
    rule,
    command,
    arrived,
    signal,
    emit,
    compare,
    adjust,
    move,
    finish,
  } = templateRules(behaviors);
  const land = arrived();
  const turn = arrived("source");
  const walk = signal("board.walk", "source");
  const tiles = spaces.map(({ id, name, x, y, marker, funds, seals }) => {
    const rules: BehaviorInstance[] = [];
    if (id === "market" || id === "mill" || id === "pier") {
      const preset =
        id === "pier" ? rulePresets.landingReward : rulePresets.landingFee;
      const transaction = createRule(preset, "adjust-on-arrival");
      transaction.action.props.attribute = "funds";
      rules.push(transaction);
    } else if (funds !== undefined) {
      rules.push(rule("trade", land, adjust("funds", funds, "actor")));
    }
    if (seals) rules.push(rule("stamp", land, adjust("seals", seals, "actor")));

    return createNode("tile", {
      id,
      name,
      props: { x, y, marker: marker ?? "" },
      behaviors: rules,
    });
  });

  return createScene(
    name,
    [
      createNode("grid", {
        id: "board",
        name: "河岸地图",
        props: {
          width: 10,
          height: 8,
          instructions: `在 ${startingTurns} 个回合内累积 ${goalFunds} 资金和 ${goalSeals} 枚贸易凭证。掷骰随机走 1–6 格，也可以花 ${carefulMoveCost} 资金稳走 2 格。只有停下的格子会结算，资金归零即破产。车站、码头、广场和茶棚可取得凭证。`,
        },
        children: [
          createNode("route", {
            id: "circuit",
            name: "环形商路",
            children: tiles,
          }),
          createNode("actor", {
            id: "pawn",
            name: "行商",
            props: { x: 2, y: 2 },
            attributes: {
              funds: startingFunds,
              seals: 0,
              turns: startingTurns,
            },
            behaviors: [
              rule("roll", command("掷骰"), move("circuit", 1, 6, "wrap")),
              rule(
                "walk",
                command(`稳走两格 · ${carefulMoveCost} 资金`),
                emit("board.walk"),
                [compare("funds", "gte", carefulMoveCost)],
              ),
              rule("walk-cost", walk, adjust("funds", -carefulMoveCost)),
              rule("walk-move", walk, move("circuit", 2, 2, "wrap")),
              rule("spend-turn", turn, adjust("turns", -1, "self", "silent")),
              rule(
                "bankrupt",
                turn,
                finish("failure", "资金用完了。商队未能完成这趟交易。"),
                [compare("funds", "eq", 0)],
              ),
              rule(
                "complete",
                turn,
                finish("success", "贸易达标。行会为你签发了下一季的商路许可。"),
                [
                  compare("funds", "gte", goalFunds),
                  compare("seals", "gte", goalSeals),
                ],
              ),
              rule(
                "out-of-turns",
                turn,
                finish("failure", "商期已结束，资金或贸易凭证未达标。"),
                [compare("turns", "eq", 0)],
              ),
            ],
          }),
        ],
      }),
    ],
    [
      {
        id: "funds",
        label: "资金",
        initial: startingFunds,
        min: 0,
        max: 99999,
      },
      { id: "seals", label: "贸易凭证", initial: 0, min: 0, max: 999 },
      {
        id: "turns",
        label: "剩余回合",
        initial: startingTurns,
        min: 0,
        max: 999,
      },
    ],
  );
}
