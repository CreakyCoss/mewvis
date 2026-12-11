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
  part,
  renderToStaticMarkup,
  resolveRule,
  rulePresets,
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
    100,
  );

  const pawn = findNode(scene, "pawn");
  pawn.behaviors.push({
    id: "loop",
    event: part("arrived", events, { scope: "grid" }),
    conditions: [],
    action: part("move-route", actions, { route: "circuit", boundary: "wrap" }),
  });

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
    findNode(towerScene, "creature").behaviors[0].event.props.label,
    "推进一格",
  );
  assert.equal(rulePresets.buttonAdvance.event.props.label, "前进");
  const pawn = findNode(scene, "pawn");
  pawn.attributes.funds = 55;
  const advance = createRule(rulePresets.buttonAdvance);
  advance.action.props.route = "circuit";
  pawn.behaviors.push(advance);
  findNode(scene, "park").behaviors.push(createRule(fee));
  findNode(scene, "station").behaviors.push(second);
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
    options.find(({ label }) => label === "掷骰"),
    () => 0.4,
  );
  assert.equal(afterReward.state.numbers.pawn.funds, 65);
  assert.equal(run.state.numbers.pawn.funds, 55);
});
