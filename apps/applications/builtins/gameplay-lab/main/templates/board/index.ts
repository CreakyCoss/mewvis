import type { EditorConfig } from "../../editor/core/definition";
import type { Scene, SceneNode } from "../../editor/core/scene/model";
import { templateRules } from "../rules";

const startingFunds = 60;
const startingTurns = 10;
const goalFunds = 85;

const contracts = [
  {
    cargo: "fruit",
    name: "果箱",
    receipt: "pier-order",
    order: "码头运单",
    pickup: "park",
    delivery: "pier",
    cost: 12,
    reward: 34,
  },
  {
    cargo: "wood",
    name: "木料",
    receipt: "guild-order",
    order: "商会运单",
    pickup: "road-2",
    delivery: "square",
    cost: 16,
    reward: 40,
  },
] as const;

const stops = [
  { id: "start", name: "行会驿站", x: 2, y: 2, marker: "驿站", funds: 10 },
  { id: "park", name: "果园货站", x: 3, y: 2, marker: "果园" },
  { id: "market", name: "集市摊位", x: 4, y: 2, marker: "集市", funds: -10 },
  { id: "lodge", name: "河岸旅店", x: 5, y: 2, marker: "旅店", funds: -6 },
  { id: "station", name: "行会车站", x: 6, y: 2, marker: "车站", funds: 16 },
  { id: "pier", name: "河岸码头", x: 7, y: 2, marker: "码头" },
  { id: "road-1", name: "积水路段", x: 7, y: 3, marker: "积水", funds: -7 },
  { id: "road-2", name: "桥头木场", x: 7, y: 4, marker: "木场" },
  { id: "road-3", name: "河岸关卡", x: 7, y: 5, marker: "关卡", funds: -10 },
  { id: "square", name: "广场商会", x: 6, y: 5, marker: "商会" },
  { id: "garden", name: "花园货摊", x: 5, y: 5, marker: "货摊", funds: 10 },
  { id: "mill", name: "河湾磨坊", x: 4, y: 5, marker: "磨坊", funds: -6 },
  { id: "road-4", name: "石板工坊", x: 3, y: 5, marker: "工坊", funds: 12 },
  { id: "road-5", name: "林间道", x: 2, y: 5, marker: "林道" },
  { id: "road-6", name: "茶棚歇脚", x: 2, y: 4, marker: "茶棚", funds: 6 },
  { id: "road-7", name: "城门", x: 2, y: 3, marker: "城门", funds: -4 },
];
const paidMoves = [
  { id: "walk", label: "稳走 1 格", steps: 1, cost: 3 },
  { id: "hurry", label: "赶路 2 格", steps: 2, cost: 5 },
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
  const completeTurn = signal("board.turn", "source");
  const settled = signal("board.settled", "source");

  const tiles = stops.map(({ id, name, x, y, marker, funds }) => {
    const pickup = contracts.find((contract) => contract.pickup === id);
    const delivery = contracts.find((contract) => contract.delivery === id);
    const rules: SceneNode["behaviors"] = [];
    let description = "停靠无收支。";

    if (funds !== undefined) {
      rules.push(
        rule("adjust-on-arrival", land, adjust("funds", funds, "actor")),
      );
      description =
        funds > 0 ? `停靠收入 ${funds} 资金。` : `停靠支付 ${-funds} 资金。`;
    }
    if (pickup) {
      const { cargo, name, receipt, cost } = pickup;
      const transaction = `board.load.${cargo}`;
      const loading = signal(transaction);
      rules.push(
        rule("load", land, emit(transaction), [
          ...contracts.map(({ cargo }) => compare(cargo, "eq", 0, "actor")),
          compare(receipt, "eq", 0, "actor"),
          compare("funds", "gte", cost, "actor"),
        ]),
        rule("pay", loading, adjust("funds", -cost, "actor")),
        rule("receive-cargo", loading, adjust(cargo, 1, "actor")),
      );
      description = `空货位且资金充足时，花 ${cost} 资金装入${name}。运单完成后这里停止装货。`;
    }
    if (delivery) {
      const { cargo, name, receipt, order, reward } = delivery;
      const transaction = `board.deliver.${cargo}`;
      const unloading = signal(transaction);
      rules.push(
        rule("deliver", land, emit(transaction), [
          compare(cargo, "eq", 1, "actor"),
          compare(receipt, "eq", 0, "actor"),
        ]),
        rule("unload", unloading, adjust(cargo, -1, "actor")),
        rule("earn", unloading, adjust("funds", reward, "actor")),
        rule("receive-order", unloading, adjust(receipt, 1, "actor")),
      );
      description = `携带${name}时，停靠可完成交付并领取${order}和 ${reward} 资金。`;
    }
    return createNode("tile", {
      id,
      name,
      props: { x, y, marker, description },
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
          background: "riverbank",
          instructions: `在 ${startingTurns} 回合内拿齐码头和商会两张运单，并留下至少 ${goalFunds} 资金。果园装果箱送到码头，木场装木料送到商会。货位只有一个，停在地块才会装卸或结算。掷骰免费，付费可准确走 1 或 2 格。`,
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
              turns: startingTurns,
              ...Object.fromEntries(
                contracts.flatMap(({ cargo, receipt }) => [
                  [cargo, 0],
                  [receipt, 0],
                ]),
              ),
            },
            behaviors: [
              rule(
                "roll",
                command("掷骰 · 1–6 格"),
                move("circuit", 1, 6, "wrap"),
              ),
              ...paidMoves.flatMap(({ id, label, steps, cost }) => {
                const transaction = `board.${id}`;
                const walking = signal(transaction, "source");
                return [
                  rule(
                    id,
                    command(`${label} · ${cost} 资金`),
                    emit(transaction),
                    [compare("funds", "gte", cost)],
                  ),
                  rule(`${id}-cost`, walking, adjust("funds", -cost)),
                  rule(
                    `${id}-move`,
                    walking,
                    move("circuit", steps, steps, "wrap"),
                  ),
                ];
              }),
              // Queue the end checks after any trade signals from the landing.
              rule("turn", arrived("source"), emit("board.turn")),
              rule(
                "spend-turn",
                completeTurn,
                adjust("turns", -1, "self", "silent"),
              ),
              rule("settle", completeTurn, emit("board.settled")),
              rule(
                "bankrupt",
                settled,
                finish("failure", "资金耗尽，商队暂停营业。"),
                [compare("funds", "eq", 0)],
              ),
              rule(
                "complete",
                settled,
                finish(
                  "success",
                  "两张运单已交齐，资金达标。商队取得下一季的商路许可。",
                ),
                [
                  ...contracts.map(({ receipt }) => compare(receipt, "eq", 1)),
                  compare("funds", "gte", goalFunds),
                ],
              ),
              rule(
                "out-of-turns",
                settled,
                finish("failure", "商期结束。须交齐两张运单并达到资金目标。"),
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
      {
        id: "turns",
        label: "剩余回合",
        initial: startingTurns,
        min: 0,
        max: 999,
      },
      ...contracts.flatMap(({ cargo, name, receipt, order }) => [
        { id: cargo, label: name, initial: 0, min: 0, max: 1 },
        { id: receipt, label: order, initial: 0, min: 0, max: 1 },
      ]),
    ],
  );
}
