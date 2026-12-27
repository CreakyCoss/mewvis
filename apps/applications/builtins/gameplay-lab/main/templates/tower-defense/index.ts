import { part } from "../../editor/core/behaviors/resolve";
import type { EditorConfig } from "../../editor/core/definition";
import type { Scene } from "../../editor/core/scene/model";
import { templateRules } from "../rules";

const startingSupplies = 5;
const gateHealth = 3;
const reward = 2;
const waves = [
  [{ id: "scout", name: "斥候", lane: "north", life: 2 }],
  [
    { id: "north-raider", name: "北路掠袭者", lane: "north", life: 3 },
    { id: "south-raider", name: "南路掠袭者", lane: "south", life: 3 },
  ],
  [
    { id: "north-guard", name: "北路重装", lane: "north", life: 4 },
    { id: "south-guard", name: "南路重装", lane: "south", life: 4 },
  ],
] as const;

const lanes = {
  north: { name: "北路", y: 2 },
  south: { name: "南路", y: 4 },
};

const towers = [
  { id: "north-tower", name: "北岸弩塔", x: 4, y: 1, range: 2, cost: 3 },
  { id: "south-tower", name: "南岸弩塔", x: 4, y: 5, range: 2, cost: 3 },
  { id: "center-tower", name: "中线炮塔", x: 7, y: 3, range: 1, cost: 4 },
];

export function createTowerDefense(
  config: EditorConfig,
  name = "峡谷塔防",
): Scene {
  const { createNode, createScene, behaviors } = config;
  const {
    rule,
    command,
    signal,
    emit,
    arrived,
    compare,
    adjust,
    move,
    describe,
    finish,
  } = templateRules(behaviors);
  const gate = { node: "valley" };
  const deploy = signal("tower.deploy");
  const advance = signal("tower.advance");
  const escaped = signal("tower.escaped");
  const defeated = signal("tower.defeated");

  const paths = Object.entries(lanes).map(([id, { name, y }]) => {
    const tiles = Array.from({ length: 9 }, (_, index) => {
      const entrance = index === 0;
      const exit = index === 8;
      return createNode("tile", {
        id: `${id}-${index}`,
        name: entrance
          ? `${name}入口`
          : exit
            ? `${name}城门`
            : `${name}路径 ${index + 1}`,
        props: {
          x: index + 1,
          y,
          marker: entrance ? "入口" : exit ? "城门" : "",
        },
        behaviors: exit
          ? [
              rule("escape", arrived(), emit("tower.escaped"), [
                compare("life", "gt", 0, "actor"),
              ]),
            ]
          : [],
      });
    });
    return createNode("route", { id, name, children: tiles });
  });

  const installations = towers.map(({ id, name, x, y, range }) =>
    createNode("actor", {
      id,
      name,
      props: { x, y, figure: "tower" },
      attributes: { built: 0 },
      behaviors: [
        rule("activate", signal(`tower.build.${id}`), adjust("built", 1)),
        rule("strike", arrived("grid"), adjust("life", -1, "actor"), [
          compare("built", "eq", 1),
          compare("life", "gt", 0, "actor"),
          part("distance", behaviors.conditions, {
            operator: "lte",
            threshold: range,
          }),
        ]),
      ],
    }),
  );

  const enemies = waves.flatMap((wave, index) =>
    wave.map(({ id, name, lane, life }) =>
      createNode("actor", {
        id,
        name,
        props: {
          x: 1,
          y: lanes[lane].y,
          figure: "creature",
          hideAtMinimum: "life",
        },
        attributes: { life: 0 },
        behaviors: [
          rule("spawn", deploy, adjust("life", life), [
            compare("wave", "eq", index + 1, gate),
          ]),
          rule("step", advance, move(lane), [compare("life", "gt", 0)]),
          rule("defeated", arrived("source"), emit("tower.defeated"), [
            compare("life", "eq", 0),
          ]),
        ],
      }),
    ),
  );

  const resolved = [defeated, escaped].flatMap((event, index) => [
    rule(`resolved-${index}`, event, adjust("remaining", -1, "self", "silent")),
    rule(
      `victory-${index}`,
      event,
      finish("success", "三波敌人均已处理，峡谷城门守住了。"),
      [
        compare("wave", "eq", waves.length),
        compare("remaining", "eq", 0),
        compare("integrity", "gt", 0),
      ],
    ),
    rule(
      `between-waves-${index}`,
      event,
      describe("本波结束。可以用补给修建防塔，再开启下一波。"),
      [
        compare("wave", "lt", waves.length),
        compare("remaining", "eq", 0),
        compare("integrity", "gt", 0),
      ],
    ),
  ]);

  return createScene(
    name,
    [
      createNode("grid", {
        id: "valley",
        name: "峡谷双路防线",
        props: {
          width: 11,
          height: 7,
          instructions: `守住 ${waves.length} 波。第一波走北路，之后双路同时来袭。用补给建塔，再开启下一波并逐轮推进。弩塔专守一侧，中线炮塔可支援双路。每击倒一名敌人获得 ${reward} 补给，漏过去一个损失一点城防。`,
        },
        attributes: {
          wave: 0,
          remaining: 0,
          integrity: gateHealth,
          supplies: startingSupplies,
        },
        children: [...paths, ...installations, ...enemies],
        behaviors: [
          ...towers.flatMap(({ id, name, cost }) => {
            const nameOfSignal = `tower.build.${id}`;
            return [
              rule(
                `build-${id}`,
                command(`建造${name} · ${cost} 补给`),
                emit(nameOfSignal),
                [
                  compare("supplies", "gte", cost),
                  compare("built", "eq", 0, { node: id }),
                ],
              ),
              rule(
                `pay-${id}`,
                signal(nameOfSignal),
                adjust("supplies", -cost),
              ),
            ];
          }),
          rule("start-wave", command("开启下一波"), emit("tower.deploy"), [
            compare("remaining", "eq", 0),
            compare("wave", "lt", waves.length),
          ]),
          rule("advance-wave", command("推进一轮"), emit("tower.advance"), [
            compare("remaining", "gt", 0),
          ]),
          rule("increase-wave", deploy, adjust("wave", 1)),
          ...waves.map((wave, index) =>
            rule(
              `count-wave-${index + 1}`,
              deploy,
              adjust("remaining", wave.length),
              [compare("wave", "eq", index + 1)],
            ),
          ),
          rule("reward-kill", defeated, adjust("supplies", reward)),
          rule("damage-gate", escaped, adjust("integrity", -1)),
          rule(
            "remove-escaped",
            escaped,
            adjust("life", -99, "actor", "silent"),
          ),
          ...resolved,
          rule(
            "lost",
            escaped,
            finish("failure", "城防耗尽。峡谷城门被突破了。"),
            [compare("integrity", "eq", 0)],
          ),
        ],
      }),
    ],
    [
      {
        id: "supplies",
        label: "补给",
        initial: startingSupplies,
        min: 0,
        max: 999,
      },
      {
        id: "integrity",
        label: "城防",
        initial: gateHealth,
        min: 0,
        max: gateHealth,
      },
      {
        id: "wave",
        label: "已开启波次",
        initial: 0,
        min: 0,
        max: waves.length,
      },
      { id: "remaining", label: "在途敌人", initial: 0, min: 0, max: 99 },
      { id: "built", label: "已建造", initial: 0, min: 0, max: 1 },
      { id: "life", label: "生命", initial: 0, min: 0, max: 99 },
    ],
  );
}
