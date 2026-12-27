import assert from "node:assert/strict";
import { createRequire } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const { outputFiles } = await build({
  stdin: {
    contents: [
      'export { createElement } from "react";',
      'export { renderToStaticMarkup } from "react-dom/server";',
      'export { templates } from "../templates";',
      'export { RulesPanel } from "./shell/panels/RulesPanel";',
      'export { builtinItems } from "./editors/default/behaviors";',
      'export * from "./core/behaviors/registry";',
      'export { part, resolveRule } from "./core/behaviors/resolve";',
      'export * from "./editors/default/behaviors/presets";',
      'export { editorRegistry } from "./editors/registry";',
      'export * from "./core/runtime/session";',
      'export { routePreviews } from "./editors/default/components/canvases/grid/route-preview";',
      'export { parseScene } from "./core/scene/parse";',
      'export * from "./core/scene/model";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  bundle: true,
  loader: { ".css": "empty" },
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  write: false,
});

const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(
  createRequire(import.meta.url),
  compiled,
  compiled.exports,
);

const {
  RulesPanel,
  builtinItems,
  controls,
  createElement,
  createRegistry,
  createRule,
  createRun,
  editorRegistry,
  dispatch,
  findNode,
  parseScene,
  part,
  renderToStaticMarkup,
  resolveRule,
  rulePresets,
  routePreviews,
  runAction,
  templates,
} = compiled.exports;

const defaultEditorConfig = editorRegistry.resolve().config;
const { behaviors: behaviorRegistry } = defaultEditorConfig;
const { actions, conditions, events } = behaviorRegistry;

test("registering a numeric action supplies its inspector and runs with the declared attribute bounds", () => {
  const multiply = {
    kind: "action",
    id: "multiply-number",
    label: "属性翻倍",
    fields: [
      {
        key: "factor",
        label: "倍率",
        type: "number",
        default: 2,
        min: 1,
        max: 8,
      },
    ],
    ready: (ctx) => !!ctx.readNumber(ctx.event.actorId, "funds"),
    execute(ctx, props) {
      const current = ctx.readNumber(ctx.event.actorId, "funds");
      ctx.writeNumber(ctx.event.actorId, "funds", current.value * props.factor);
    },
  };

  const registry = createRegistry([...builtinItems, multiply]);
  const scene = templates[0].create(defaultEditorConfig);
  scene.attributes[0].max = 150;
  findNode(scene, "pawn").attributes.funds = 100;
  const market = findNode(scene, "market");
  market.behaviors[0].action = part(multiply.id, registry.actions);

  const inspector = renderToStaticMarkup(
    createElement(RulesPanel, { scene, node: market, registry, change() {} }),
  );
  assert.match(inspector, /属性翻倍/);
  assert.match(inspector, /aria-label="倍率"/);

  const run = createRun(scene, registry);
  const roll = controls(run, findNode(run.scene, "board"))[0];
  const result = runAction(run, roll, () => 0.2);
  assert.equal(run.state.numbers.pawn.funds, 100);
  assert.equal(result.state.numbers.pawn.funds, 150);
  assert.throws(
    () => createRegistry([...builtinItems, multiply, multiply]),
    /重复/,
  );
});

test("registered events can generate controls or enter the same dispatcher directly", () => {
  const pulse = {
    kind: "event",
    id: "pulse-test",
    label: "计数信号",
    fields: [],
    matches: ({ event }) => event.type === "pulse-test",
    control: (owner) => ({
      label: "发送信号",
      event: { type: "pulse-test", actorId: owner.id },
    }),
  };
  const registry = createRegistry([...builtinItems, pulse]);
  const scene = templates[0].create(defaultEditorConfig);
  const pawn = findNode(scene, "pawn");
  pawn.attributes.funds = 100;
  pawn.behaviors = [
    {
      id: "gain",
      event: part(pulse.id, registry.events),
      conditions: [],
      action: part("adjust-number", actions, { attribute: "funds", amount: 5 }),
    },
  ];

  const run = createRun(scene, registry);
  const control = controls(run, findNode(run.scene, "board"))[0];
  assert.equal(control.label, "发送信号");
  assert.equal(runAction(run, control).state.numbers.pawn.funds, 105);
  assert.equal(
    dispatch(run, { type: "pulse-test", actorId: pawn.id }).state.numbers.pawn
      .funds,
    105,
  );
});

test("invalid parts fail closed, and a movement event cycle rolls back the command", () => {
  const scene = templates[0].create(defaultEditorConfig);
  const market = findNode(scene, "market");
  market.behaviors[0].action.props.amount = 500000;
  const inactive = createRun(scene, behaviorRegistry);
  const move = controls(inactive, findNode(inactive.scene, "board"))[0];
  assert.match(inactive.message, /跳过 1 条/);
  assert.equal(
    runAction(inactive, move, () => 0.2).state.numbers.pawn.funds,
    60,
  );

  const pawn = findNode(scene, "pawn");
  pawn.behaviors = [
    pawn.behaviors[0],
    {
      id: "loop",
      event: part("arrived", events, { scope: "grid" }),
      conditions: [],
      action: part("move-route", actions, {
        route: "circuit",
        boundary: "wrap",
      }),
    },
  ];

  const run = createRun(scene, behaviorRegistry);
  const roll = controls(run, findNode(run.scene, "board"))[0];
  const result = runAction(run, roll, () => 0.2);
  assert.match(result.message, /触发次数超限/);
  assert.equal(result.state, run.state);
});

test("copied and hand-authored rules use the same format and validation", () => {
  const recovery = rulePresets.lowValueRecovery;
  const first = createRule(recovery);
  first.conditions[0].props.attribute = "funds";
  first.action.props.attribute = "funds";
  const second = createRule(first);
  assert.notEqual(first.id, second.id);
  first.conditions[0].props.threshold = 5;
  first.action.props.amount = 2;
  assert.equal(second.conditions[0].props.threshold, 50);
  assert.equal(second.action.props.amount, 20);
  assert.equal(recovery.conditions[0].props.attribute, "");
  assert.equal(recovery.action.props.attribute, "");

  const authored = createRule(
    {
      event: part("arrived", events, { scope: "self" }),
      conditions: [
        part("number", conditions, {
          attribute: "funds",
          operator: "lt",
          threshold: 50,
        }),
      ],
      action: part("adjust-number", actions, {
        attribute: "funds",
        amount: 20,
      }),
    },
    second.id,
  );
  assert.deepEqual(second, authored);
  assert.ok(resolveRule(second, behaviorRegistry));
  assert.deepEqual(
    resolveRule(second, behaviorRegistry),
    resolveRule(authored, behaviorRegistry),
  );

  const scene = templates[0].create(defaultEditorConfig);
  assert.deepEqual(scene, templates[0].create(defaultEditorConfig));
  const fee = createRule(rulePresets.landingFee, "adjust-on-arrival");
  fee.action.props.attribute = "funds";
  assert.deepEqual(findNode(scene, "market").behaviors[0], fee);
  const towerScene = templates[1].create(defaultEditorConfig);
  assert.deepEqual(towerScene, templates[1].create(defaultEditorConfig));
  assert.equal(
    findNode(towerScene, "valley").behaviors.find(
      ({ id }) => id === "advance-wave",
    ).event.props.label,
    "推进一轮",
  );
  assert.equal(rulePresets.buttonAdvance.event.props.label, "前进");
  const pawn = findNode(scene, "pawn");
  pawn.attributes.funds = 55;
  const advance = createRule(rulePresets.buttonAdvance);
  advance.action.props.route = "circuit";
  pawn.behaviors.push(advance);
  findNode(scene, "park").behaviors = [createRule(fee)];
  findNode(scene, "station").behaviors = [second];
  const run = createRun(scene, behaviorRegistry);
  const board = findNode(run.scene, "board");
  const options = controls(run, board);
  const afterFee = runAction(
    run,
    options.find(({ label }) => label === "前进"),
  );
  assert.equal(afterFee.state.numbers.pawn.funds, 45);
  const afterReward = runAction(
    afterFee,
    options.find(({ id }) => id === "roll"),
    () => 0.4,
  );
  assert.equal(afterReward.state.numbers.pawn.funds, 65);
  assert.equal(run.state.numbers.pawn.funds, 55);
});

function startTemplate(id) {
  const template = templates.find((choice) => choice.id === id);
  const scene = template.create(defaultEditorConfig);
  const parsed = parseScene(JSON.stringify(scene), defaultEditorConfig);
  assert.equal(parsed.ok, true, JSON.stringify(parsed));
  return createRun(parsed.scene, behaviorRegistry);
}

function play(run, viewId, id, random) {
  const view = findNode(run.scene, viewId);
  const current =
    view.type === "graph"
      ? findNode(
          run.scene,
          run.state.selectedChildren[viewId] ?? view.props.entry,
        )
      : undefined;
  const option = controls(run, view, current).find(
    (control) => control.id === id || control.nodeId === id,
  );
  assert.ok(option, id);
  assert.equal(option.disabled, false, id);
  return runAction(run, option, random);
}

test("the default board supports two paid routes, a single cargo slot, and end-of-game settlement", () => {
  const start = startTemplate("board");
  const follow = (run, commands) =>
    commands.reduce((current, id) => play(current, "board", id), run);

  const orchard = play(start, "board", "walk");
  assert.equal(orchard.state.numbers.pawn.funds, 45);
  assert.equal(orchard.state.numbers.pawn.fruit, 1);
  const woodWhileLoaded = play(orchard, "board", "roll", () => 0.95);
  assert.equal(woodWhileLoaded.state.numbers.pawn.wood, 0);
  assert.equal(woodWhileLoaded.state.numbers.pawn.funds, 45);

  const stationRoute = ["walk", "walk", "hurry", "walk", "hurry", "hurry"];
  const shortClock = structuredClone(start.scene);
  findNode(shortClock, "pawn").attributes.turns = stationRoute.length;
  const wonAtBell = follow(
    createRun(shortClock, behaviorRegistry),
    stationRoute,
  );
  assert.equal(wonAtBell.result.outcome, "success");
  assert.equal(wonAtBell.state.numbers.pawn.turns, 0);
  assert.equal(wonAtBell.state.numbers.pawn.funds, 88);
  assert.equal(wonAtBell.state.numbers.pawn["pier-order"], 1);
  assert.equal(wonAtBell.state.numbers.pawn["guild-order"], 1);

  const workshopRoute = follow(start, [
    "walk",
    "hurry",
    "hurry",
    "hurry",
    "hurry",
    "walk",
    "hurry",
  ]);
  assert.equal(workshopRoute.result.outcome, "success");
  assert.equal(workshopRoute.state.numbers.pawn.funds, 91);

  const broke = structuredClone(start.scene);
  findNode(broke, "pawn").attributes.funds = 5;
  const bankrupt = play(
    createRun(broke, behaviorRegistry),
    "board",
    "roll",
    () => 0.2,
  );
  assert.equal(bankrupt.result.outcome, "failure");
  assert.match(bankrupt.result.message, /资金耗尽/);

  findNode(broke, "pawn").attributes.funds = 60;
  findNode(broke, "pawn").attributes.turns = 1;
  const late = play(
    createRun(broke, behaviorRegistry),
    "board",
    "roll",
    () => 0.2,
  );
  assert.equal(late.result.outcome, "failure");
  assert.match(late.result.message, /商期结束/);
});

test("route previews share movement rules and report all parts of a trade", () => {
  const start = startTemplate("board");
  const grid = findNode(start.scene, "board");
  const [roll, walk, hurry] = routePreviews(start, grid, controls(start, grid));
  assert.deepEqual(
    [...roll.cells.keys()],
    ["park", "market", "lodge", "station", "pier", "road-1"],
  );
  assert.deepEqual([...walk.cells], [["park", [1]]]);
  assert.deepEqual([...hurry.cells], [["market", [2]]]);
  assert.equal(start.state.numbers.pawn.funds, 60);

  const moved = play(start, "board", "walk");
  assert.match(moved.reports[0], /60 → 57/);
  assert.match(moved.reports[1], /前进 1 步/);
  assert.match(moved.reports[2], /57 → 45/);
  assert.match(moved.reports[3], /果箱 0 → 1/);
});

test("the tower defense can win all three waves by investing kill rewards and loses when the gate falls", () => {
  function fight(run, wave) {
    run = play(run, "valley", "start-wave");
    assert.equal(run.state.numbers.valley.wave, wave);
    assert.equal(run.state.numbers.valley.remaining, wave === 1 ? 1 : 2);
    for (
      let step = 0;
      step < 8 && run.state.numbers.valley.remaining && !run.result;
      step++
    ) {
      run = play(run, "valley", "advance-wave");
    }
    assert.ok(run.result || run.state.numbers.valley.remaining === 0);
    return run;
  }

  const start = startTemplate("tower-defense");
  let run = start;
  for (const [index, tower] of [
    "north-tower",
    "south-tower",
    "center-tower",
  ].entries()) {
    run = play(run, "valley", "build-" + tower);
    assert.equal(run.state.numbers[tower].built, 1);
    run = fight(run, index + 1);
  }
  assert.equal(run.result.outcome, "success");
  assert.equal(run.state.numbers.valley.integrity, 3);
  assert.equal(run.state.numbers.valley.supplies, 5);

  const lost = fight(fight(start, 1), 2);
  assert.equal(lost.result.outcome, "failure");
  assert.equal(lost.state.numbers.valley.integrity, 0);
  assert.equal(lost.state.numbers.valley.remaining, 0);
  assert.deepEqual(controls(lost, findNode(lost.scene, "valley")), []);
});

test("the story has two earned endings, a failed crossing, and a safe exit when the tide runs out", () => {
  const start = startTemplate("story");
  const follow = (ids) =>
    ids.reduce((run, id) => play(run, "story", id), start);
  const ferry = play(start, "story", "board-boat");
  const ferryOptions = controls(
    ferry,
    findNode(ferry.scene, "story"),
    findNode(ferry.scene, "ferry"),
  );
  assert.equal(
    ferryOptions.find(({ nodeId }) => nodeId === "show-ledger").disabled,
    true,
  );

  const endings = [
    [
      "truth",
      "success",
      [
        "search-store",
        "take-ledger",
        "ledger-return",
        "board-boat",
        "show-ledger",
      ],
    ],
    [
      "beacon",
      "success",
      ["search-store", "take-oil", "oil-return", "walk-road", "ignite-beacon"],
    ],
    ["grounded", "failure", ["board-boat", "follow-false-light"]],
    [
      "retreat",
      "success",
      [
        "board-boat",
        "test-water",
        "bow-return",
        "walk-road",
        "go-back-for-oil",
        "jetty-withdraw",
      ],
    ],
  ];
  for (const [ending, outcome, choices] of endings) {
    const run = follow(choices);
    assert.equal(run.state.selectedChildren.story, ending);
    assert.equal(run.result.outcome, outcome);
    assert.deepEqual(controls(run, findNode(run.scene, "story")), []);
  }
});
