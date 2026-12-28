import type { Rule, Scene } from "../../editor/protocol";
import {
  all,
  attr,
  change,
  check,
  command,
  expose,
  finish,
  integer,
  node,
  numberParam,
  param,
  part,
  ref,
  report,
  rule,
  set,
  single,
  text,
} from "../presets";
import { contracts, stops } from "./route";
import background from "../../../assets/riverbank-map.webp?inline";
import landmarks from "../../../assets/trade-stops.webp?inline";

export const board = single(
  {
    id: "board",
    title: "河岸棋盘",
    tags: ["棋盘", "经营"],
    summary: "沿河运货，交齐两张运单，在商期结束前攒够资金。",
    version: "1.0.0",
    cover: background,
    coverSprites: {
      asset: "landmarks",
      columns: 4,
      rows: 4,
      frames: [1, 2, 0, 5],
    },
    requires: { core: 1, grid: 1 },
    entries: { game: { label: "创建游戏" }, scene: { label: "添加商路" } },
    inputs: [
      {
        id: "turns",
        label: "商期回合",
        type: "integer",
        min: 1,
        max: 999,
        default: 10,
      },
      {
        id: "goal",
        label: "资金目标",
        type: "integer",
        min: 1,
        max: 99999,
        default: 85,
      },
      {
        id: "funds",
        label: "初始资金",
        type: "integer",
        min: 1,
        max: 99999,
        default: 60,
      },
    ],
    assets: [
      {
        id: "riverbank",
        type: "image/webp",
        source: background,
        required: false,
      },
      {
        id: "landmarks",
        type: "image/webp",
        source: landmarks,
        required: false,
      },
    ],
  },
  (id, input) => {
    const parameters = [
      numberParam("turns", "回合上限", Number(input.turns), 999, 1),
      numberParam("goal", "资金目标", Number(input.goal), 99999, 1),
      numberParam("funds", "初始资金", Number(input.funds), 99999, 1),
      numberParam("fee", "稳走费用", 3),
      numberParam("hurryFee", "赶路费用", 5),
      ...contracts.flatMap((c) => [
        numberParam(c.cargo + "-cost", c.name + "进价", c.cost),
        numberParam(c.cargo + "-reward", c.name + "交付收入", c.reward),
      ]),
    ];
    const route = ref("circuit");
    const move = (steps: number) =>
      part("grid.move", { steps, route, boundary: "wrap" });
    const rules: Rule[] = [
      rule("pawn", "roll", command("掷骰 · 1–6 格"), [
        part("grid.move", {
          minSteps: 1,
          maxSteps: 6,
          route,
          boundary: "wrap",
        }),
      ]),
      ...[
        ["walk", "稳走 1 格", "fee", 1],
        ["hurry", "赶路 2 格", "hurryFee", 2],
      ].map(([key, label, price, steps]) => {
        const cost = param(String(price));
        return rule(
          "pawn",
          String(key),
          command(text(String(label), " · ", cost, " 资金"), "资金不足"),
          [change(attr("funds"), { neg: cost }), move(Number(steps))],
          check(attr("funds"), "gte", cost),
        );
      }),
      rule("pawn", "turn", part("grid.arrived", { scope: "actor" }), [
        change(attr("turns"), -1),
      ]),
    ];
    const tiles = stops.map((stop, i) => {
      const { id, name, x, y, marker, funds } = stop;
      const land = part("grid.arrived", { scope: "target" });
      const money = attr("funds", "actor");
      if (funds !== undefined) {
        const key = "stop-" + id;
        parameters.push(numberParam(key, name + "收支", funds, 99999, -99999));
        rules.push(
          rule(id, key, land, [
            change(money, param(key)),
            report(text(name, " · 资金变化 ", param(key))),
          ]),
        );
      }
      for (const c of contracts) {
        const receipt = attr(c.receipt, "actor"),
          cargo = attr(c.cargo, "actor"),
          cost = param(c.cargo + "-cost"),
          reward = param(c.cargo + "-reward");
        if (c.pickup === id)
          rules.push(
            rule(
              id,
              "load-" + c.cargo,
              land,
              [
                change(money, { neg: cost }),
                set(cargo, 1),
                report(text("装入", c.name, "，支付 ", cost, " 资金")),
              ],
              all(
                ...contracts.map((x) => check(attr(x.cargo, "actor"), "eq", 0)),
                check(receipt, "eq", 0),
                check(money, "gte", cost),
              ),
            ),
          );
        if (c.delivery === id)
          rules.push(
            rule(
              id,
              "deliver-" + c.cargo,
              land,
              [
                set(cargo, 0),
                change(money, reward),
                set(receipt, 1),
                report(text("取得", c.order, "，收入 ", reward, " 资金")),
              ],
              all(check(cargo, "eq", 1), check(receipt, "eq", 0)),
            ),
          );
      }
      return node("grid.tile", id, name, {
        x,
        y,
        marker,
        image: { ref: "asset", id: "landmarks" },
        frame: i,
        columns: 4,
        rows: 4,
      });
    });
    const settled = part("core.settled");
    rules.push(
      rule(
        "pawn",
        "bankrupt",
        settled,
        [finish("failure", "资金耗尽，商队暂停营业。")],
        check(attr("funds"), "eq", 0),
        30,
      ),
      rule(
        "pawn",
        "complete",
        settled,
        [finish("success", "两张运单已交齐，商队取得下一季的商路许可。")],
        all(
          ...contracts.map((c) => check(attr(c.receipt), "eq", 1)),
          check(attr("funds"), "gte", param("goal")),
        ),
        20,
      ),
      rule(
        "pawn",
        "out-of-turns",
        settled,
        [finish("failure", "商期结束。须交齐两张运单并达到资金目标。")],
        check(attr("turns"), "eq", 0),
        10,
      ),
    );
    const pawn = {
      ...node("grid.actor", "pawn", "行商", {
        startRoute: route,
        marker: "商",
      }),
      initial: {
        funds: param("funds"),
        turns: param("turns"),
        ...Object.fromEntries(
          contracts.flatMap((c) => [
            [c.cargo, 0],
            [c.receipt, 0],
          ]),
        ),
      },
    };
    const map = node(
      "grid.map",
      "board",
      "环河商路",
      {
        width: 10,
        height: 8,
        background: { ref: "asset", id: "riverbank" },
        instructions:
          "果园装果箱送到码头，木场装木料送到商会。货位只有一个，停靠才会交易。交齐运单并达到资金目标即可获胜。",
      },
      [node("grid.route", "circuit", "环形商路", {}, tiles), pawn],
    );
    const scene: Scene = {
      id,
      name: "河岸棋盘",
      root: node("core.root", "root", "场景", {}, [map]),
      parameters,
      attributes: [
        integer("funds", "资金"),
        integer("turns", "剩余回合", 999),
        ...contracts.flatMap((c) => [
          integer(c.cargo, c.name, 1),
          integer(c.receipt, c.order, 1),
        ]),
      ],
      rules,
      authoring: {
        fields: expose(parameters, (p) =>
          p.id.startsWith("stop-")
            ? "站点收支"
            : p.id.includes("-")
              ? "货物交易"
              : "商路规则",
        ),
      },
    };
    return { scene };
  },
);
