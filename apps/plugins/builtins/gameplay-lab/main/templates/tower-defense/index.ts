import type { Rule, Scene, Prototype } from "../../editor/protocol";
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
import background from "../../../assets/valley-map.webp?inline";
import sprites from "../../../assets/forts.webp?inline";

const towers = [
  {
    id: "north-tower",
    name: "北岸弩塔",
    x: 4,
    y: 1,
    range: 2,
    cost: 3,
    frame: 0,
  },
  {
    id: "south-tower",
    name: "南岸弩塔",
    x: 4,
    y: 5,
    range: 2,
    cost: 3,
    frame: 0,
  },
  {
    id: "center-tower",
    name: "中线炮塔",
    x: 7,
    y: 3,
    range: 1,
    cost: 4,
    frame: 1,
  },
];
const lanes = [
  { id: "north", name: "北路", y: 2 },
  { id: "south", name: "南路", y: 4 },
];
const waves = [
  [{ name: "斥候", lane: "north", life: 2 }],
  [
    { name: "北路掠袭者", lane: "north", life: 3 },
    { name: "南路掠袭者", lane: "south", life: 3 },
  ],
  [
    { name: "北路重装", lane: "north", life: 4 },
    { name: "南路重装", lane: "south", life: 4 },
  ],
];
const sprite = (frame: number) => ({
  image: { ref: "asset", id: "forts" },
  frame,
  columns: 2,
  rows: 2,
});
const signal = (name: string) => part("core.signal", { name });
const emit = (name: string) => part("core.emit", { name });

export const towerDefense = single(
  {
    id: "tower-defense",
    title: "峡谷塔防",
    version: "1.0.0",
    requires: { core: 1, grid: 1 },
    summary: "在南北两岸布置防塔，抵挡三波来袭的敌人，守住峡谷城门。",
    guide: {
      tagline: "策略塔防 · 三波来袭",
      pitch: "北岸传来马蹄声。第一笔补给，是建一座弩塔，还是留给中线炮塔？",
      steps: [
        "选中塔位查看射程，花费补给建塔。第一波敌人从北路来。",
        "开启一波后逐轮推进。击败敌人会得到补给，每漏过一人损失 1 点城防。",
        "三波之后城防仍有剩余，即可获胜。",
      ],
      editable:
        "起始补给、城防、击败奖励、防塔造价与射程、伤害和每波敌人的生命",
    },
    openings: [
      {
        id: "regular",
        title: "标准守城",
        summary: "三个塔位都能选。",
        hint: "建造中线炮塔需要 4 补给，建好后还剩 1。",
        inputs: {},
      },
      {
        id: "shortage",
        title: "补给紧缺",
        summary: "开局只够建一座弩塔。",
        hint: "中线炮塔还差 1 补给。第一波从北路来，可以先建北岸弩塔。",
        inputs: { starting: 3 },
      },
      {
        id: "last-stand",
        title: "背水一战",
        summary: "城防只剩 1 点，击败奖励更高。",
        hint: "击败一名敌人就能补回 3 点，正好够再建一座弩塔。",
        inputs: { starting: 3, gate: 1, reward: 3 },
      },
    ],
    tags: ["塔防", "策略"],
    cover: background,
    coverSprites: {
      composition: "crossing",
      asset: "forts",
      columns: 2,
      rows: 2,
      frames: [0, 3, 1, 2, 0],
    },
    entries: { game: { label: "创建游戏" }, scene: { label: "添加防线" } },
    inputs: [
      {
        id: "starting",
        label: "起始补给",
        type: "integer",
        min: 0,
        max: 999,
        default: 5,
      },
      {
        id: "gate",
        label: "城防耐久",
        type: "integer",
        min: 1,
        max: 999,
        default: 3,
      },
      {
        id: "reward",
        label: "击败奖励",
        type: "integer",
        min: 0,
        max: 999,
        default: 2,
      },
    ],
    assets: [
      { id: "valley", type: "image/webp", source: background, required: false },
      { id: "forts", type: "image/webp", source: sprites, required: false },
    ],
  },
  (id, input) => {
    const parameters = [
      numberParam("starting", "起始补给", Number(input.starting), 999),
      numberParam("gate", "城防耐久", Number(input.gate), 999, 1),
      numberParam("reward", "击败奖励", Number(input.reward), 999),
    ];
    const gate = ref("valley"),
      actorLife = attr("life", "actor"),
      balance = attr("supplies", gate);
    const wave = attr("wave", gate),
      remaining = attr("remaining", gate),
      integrity = attr("integrity", gate);
    const rules: Rule[] = [];
    const paths = lanes.map((lane) =>
      node(
        "grid.route",
        lane.id,
        lane.name,
        {},
        Array.from({ length: 9 }, (_, i) => {
          const marker = i === 0 ? "入口" : i === 8 ? "城门" : "";
          return node(
            "grid.tile",
            lane.id + "-" + i,
            lane.name + (marker || "路径 " + (i + 1)),
            { x: i + 1, y: lane.y, marker },
          );
        }),
      ),
    );
    const buildings = towers.map(({ id, name, x, y, cost, range, frame }) => {
      const price = param(id + "-cost"),
        radius = param(id + "-range"),
        attack = param(id + "-power");
      parameters.push(
        numberParam(id + "-cost", name + "造价", cost, 999),
        numberParam(id + "-range", name + "射程", range, 18),
        numberParam(id + "-power", name + "伤害", 1, 99),
      );
      rules.push(
        rule(
          id,
          "build-" + id,
          command(
            text("建造", name, " · ", price, " 补给"),
            "已建造或补给不足",
          ),
          [
            change(balance, { neg: price }),
            set(attr("built"), 1),
            report(name + "已建造。"),
          ],
          all(check(attr("built"), "eq", 0), check(balance, "gte", price)),
        ),
        rule(
          id,
          "strike-" + id,
          part("grid.arrived", { scope: "map" }),
          [change(actorLife, { neg: attack })],
          all(
            check(attr("built"), "eq", 1),
            part("core.hasAttribute", { attribute: actorLife }),
            check(actorLife, "gt", 0),
            part("grid.distance", {
              subject: "actor",
              op: "lte",
              value: radius,
            }),
          ),
          30,
        ),
      );
      return {
        ...node("grid.actor", id, name, {
          x,
          y,
          marker: name,
          ...sprite(frame),
          radius,
          compact: true,
        }),
        initial: { built: 0 },
      };
    });
    rules.push(
      rule(
        "valley",
        "start-wave",
        command("开启下一波", "请先处理在途敌人"),
        [change(wave, 1), emit("deploy")],
        all(check(remaining, "eq", 0), check(wave, "lt", waves.length)),
      ),
      rule(
        "valley",
        "advance-wave",
        command("推进一轮", "尚未开启波次"),
        [emit("advance")],
        check(remaining, "gt", 0),
      ),
    );
    const raider: Prototype = {
      id: "raider",
      name: "来袭者",
      type: "grid.actor",
      rules: [],
      initial: { life: 1 },
    };
    waves.forEach((enemies, i) => {
      const actions = enemies.map((enemy) => {
        const key = enemy.lane + "-life-" + (i + 1);
        parameters.push(
          numberParam(key, enemy.name + "生命", enemy.life, 99, 1),
        );
        return part("core.spawn", {
          prototype: { ref: "prototype", id: raider.id },
          parent: gate,
          props: {
            ...sprite(i === 2 ? 2 : 3),
            startRoute: ref(enemy.lane),
            marker: enemy.name,
            compact: true,
          },
          initial: { life: param(key) },
        });
      });
      rules.push(
        rule(
          "valley",
          "deploy-" + (i + 1),
          signal("deploy"),
          [
            set(remaining, enemies.length),
            ...actions,
            report(text("第 ", wave, " 波进入峡谷。")),
          ],
          check(wave, "eq", i + 1),
        ),
      );
    });
    // A lethal hit at the last tile takes precedence over escape. Both paths
    // retire the same instance, so it cannot pay a reward and damage the gate.
    const arrived = part("grid.arrived", { scope: "actor" });
    const remove = (reason: string) =>
      part("core.destroy", { subject: "self", reason });
    const ownerPrototypeId = raider.id;
    rules.push(
      {
        id: "advance",
        ownerPrototypeId,
        on: signal("advance"),
        then: [part("grid.move", { steps: 1 })],
      },
      {
        id: "defeated",
        ownerPrototypeId,
        on: arrived,
        priority: 20,
        when: check(attr("life"), "eq", 0),
        then: [
          change(balance, param("reward")),
          change(remaining, -1),
          report(text("击败一名敌人，获得 ", param("reward"), " 补给。")),
          remove("defeated"),
        ],
      },
      {
        id: "escaped",
        ownerPrototypeId,
        on: arrived,
        priority: 10,
        when: part("grid.atEnd", { subject: "self" }),
        then: [
          change(integrity, -1),
          change(remaining, -1),
          report("敌人穿过防线，城防下降 1。"),
          remove("escaped"),
        ],
      },
      rule(
        "valley",
        "lost",
        part("core.settled"),
        [finish("failure", "城防耗尽。峡谷城门被突破了。")],
        check(integrity, "eq", 0),
        10,
      ),
      rule(
        "valley",
        "victory",
        part("core.settled"),
        [finish("success", "三波敌人均已处理，峡谷城门守住了。")],
        all(
          check(wave, "eq", waves.length),
          check(remaining, "eq", 0),
          check(integrity, "gt", 0),
        ),
      ),
    );
    const map = {
      ...node(
        "grid.map",
        "valley",
        "峡谷双路防线",
        {
          width: 11,
          height: 7,
          background: { ref: "asset", id: "valley" },
          instructions:
            "第一波从北路来，之后两路同时来袭。建塔后开启下一波，逐轮推进。击败敌人可获得补给，每漏过一人损失 1 点城防。选择防塔可查看射程。",
        },
        [...paths, ...buildings],
      ),
      initial: {
        wave: 0,
        remaining: 0,
        integrity: param("gate"),
        supplies: param("starting"),
      },
    };
    const scene: Scene = {
      id,
      name: "峡谷塔防",
      parameters,
      rules,
      root: node("core.root", "root", "场景", {}, [map]),
      attributes: [
        integer("wave", "已开启波次", 3),
        integer("remaining", "在途敌人", 99),
        integer("integrity", "城防", 999),
        integer("supplies", "补给", 999),
        integer("built", "已建造", 1),
      ],
      authoring: {
        fields: expose(parameters, (p) => {
          const tower = towers.find((t) => p.id.startsWith(t.id + "-"));
          if (tower) return "防塔 / " + tower.name;
          if (p.id.includes("-life-"))
            return "波次 / 第 " + p.id.split("-").at(-1) + " 波";
          return "开局";
        }),
      },
    };
    return {
      scene,
      shared: {
        attributes: [integer("life", "生命", 99)],
        prototypes: [raider],
      },
    };
  },
  ({ starting, gate, reward }) => {
    const funds = Number(starting);
    if (funds < towers[0].cost)
      return {
        caution: true,
        message:
          "建第一座弩塔还差 " +
          (towers[0].cost - funds) +
          " 补给，可提高起始补给或调整造价。",
      };
    const tower = funds >= towers[2].cost ? towers[2] : towers[0];
    return {
      message:
        "建好" +
        tower.name +
        "后余 " +
        (funds - tower.cost) +
        " 补给。" +
        (gate === 1
          ? "不能漏过任何敌人。"
          : "每次击败敌人可获得 " + reward + " 补给。"),
    };
  },
);
