import test from "node:test";
import assert from "node:assert/strict";
import { fixture, full } from "../helpers.mjs";
const { editor, createEditor, core, grid } = full();
const doc = () => fixture("game.example.json");
const probe = (definitions = []) => ({
  id: "probe",
  major: 1,
  requires: { core: 1 },
  definitions,
});
test("extension dependencies, capability access and prerequisite declarations are enforced", () => {
  for (const def of [
    { parents: ["grid.map"] },
    {
      provides: ["core.ordered"],
      writeCapability: { "core.ordered": () => {} },
    },
    { readCapability: { "core.ordered": () => {} } },
  ]) {
    assert.throws(() =>
      createEditor({
        modules: [
          core,
          grid,
          probe([
            { kind: "component", type: "probe.box", label: "box", ...def },
          ]),
        ],
      }),
    );
  }
  const missing = {
    ...probe([
      {
        kind: "component",
        type: "probe.box",
        label: "box",
        provides: ["grid.movable"],
        writeCapability: { "grid.movable": () => {} },
      },
    ]),
    requires: { core: 1, grid: 1 },
  };
  assert.throws(
    () => createEditor({ modules: [core, grid, missing] }),
    /前置能力/,
  );
});
test("a plan cannot be swapped or mutated after linking", () => {
  const plan = editor.compile(doc());
  assert.throws(
    () =>
      createEditor({ modules: [core] }).start(plan, {
        runId: "other",
        seed: 0,
      }),
    /编译/,
  );
  assert.equal(plan.plans.set, undefined);
  assert.throws(() =>
    plan.plans.get("quay").listeners.get("core.command").pop(),
  );
});
test("a game event has no access to entities or scene effects, even inside an extension", () => {
  let called = 0;
  const mod = probe([
    {
      kind: "action",
      type: "probe.check",
      label: "范围",
      domain: "game",
      execute: (ctx) => {
        called++;
        assert.deepEqual(ctx.entities, []);
        for (const operation of [
          () => ctx.find("root"),
          () => ctx.children({ id: "root" }),
          () => ctx.entity({ ref: "node", id: "root" }),
          () => ctx.read({ ref: "count", prototypeId: "x" }),
          () => ctx.signal("name", false),
          () => ctx.enter("start", true),
        ])
          assert.throws(operation, /场景/);
      },
    },
  ]);
  const e = createEditor({ modules: [core, mod] }),
    g = e.createBlank();
  g.requires.probe = 1;
  g.rules = [
    {
      id: "check",
      on: { type: "core.signal", args: { name: "ok" } },
      then: [{ type: "probe.check", args: {} }],
    },
  ];
  g.scenes[0].rules.push({
    id: "ready",
    ownerId: "root",
    on: { type: "core.sceneEntered", args: {} },
    then: [{ type: "core.emit", args: { name: "ok", scope: "game" } }],
  });
  e.start(e.compile(g), { runId: "a", seed: 0 });
  assert.equal(called, 1);
});
test("comparison and overflow have a single spelling in rule data", () => {
  const { definitions } = editor.describe();
  const op = definitions.find(
    (d) => d.kind === "condition" && d.type === "core.compare",
  ).fields.op;
  assert.deepEqual(op.choices, ["eq", "ne", "lt", "lte", "gt", "gte"]);
  const game = doc();
  const rule = game.scenes[0].rules[0];
  rule.when.all[0].args.op = "ne";
  rule.when.all[0].args.right = true;
  const target = rule.then[0].args.target;
  for (const action of [
    { type: "core.add", args: { target, delta: 5, overflow: "clamp" } },
    { type: "core.set", args: { target, value: 5, overflow: "reject" } },
  ]) {
    rule.then = [action];
    assert.equal(editor.validate(game).playable, true);
    action.args.clamp = true;
    const result = editor.validate(game);
    assert.equal(result.playable, false);
    assert.ok(
      result.diagnostics.some(
        (d) => d.code === "ARGUMENT_INVALID" && d.message.includes("clamp"),
      ),
    );
  }
});

test("invalid rule arguments fail before starting a run", () => {
  for (const action of [
    { type: "core.add", args: { target: "funds", delta: 1 } },
    {
      type: "core.add",
      args: { target: { ref: "attr", id: "loaded", of: "self" }, delta: 1 },
    },
    { type: "grid.move", args: { steps: -1 } },
    { type: "grid.move", args: { minSteps: 2, maxSteps: 1 } },
    { type: "core.enterScene", args: { scene: "quay" } },
  ]) {
    const g = doc();
    g.scenes[0].rules[0].then = [action];
    assert.equal(editor.validate(g).playable, false, JSON.stringify(action));
  }
});
test("IDs and local definitions cannot silently shadow a prototype attribute", () => {
  const g = doc();
  assert.deepEqual(editor.planIds(g, [{ kind: "attribute", base: "funds" }]), [
    "funds-2",
  ]);
  g.attributes.push({ ...g.scenes[0].attributes[0] });
  assert.ok(
    editor.validate(g).diagnostics.some((d) => d.code === "ATTRIBUTE_SHADOWED"),
  );
});
test("bind and detach only touch compatible expression slots and enforce the expected value", () => {
  const g = doc(),
    path = ["scenes", 0, "rules", 0, "when", "all", 1, "args", "right"];
  const param = { ref: "param", scope: "scene", id: "fee" };
  const detached = editor.apply(g, {
    type: "detachParameter",
    path,
    expected: param,
  });
  assert.equal(detached.status, "ready");
  assert.equal(
    editor.apply(detached.next, {
      type: "detachParameter",
      path,
      expected: param,
    }).status,
    "rejected",
  );
  const back = editor.apply(detached.next, {
    type: "bindParameter",
    path,
    expected: 7,
    parameter: param,
  });
  assert.deepEqual(back.next, g);
  for (const cmd of [
    {
      type: "bindParameter",
      path: ["title"],
      expected: g.title,
      parameter: param,
    },
    { type: "detachParameter", path: ["title"], expected: g.title },
    {
      type: "bindParameter",
      path,
      expected: param,
      parameter: { ref: "global", id: "deliveries" },
    },
  ])
    assert.equal(editor.apply(g, cmd).status, "rejected");
  const update = editor.apply(g, {
    type: "updateParameter",
    scope: "scene",
    sceneId: "quay",
    id: "fee",
    changes: { min: undefined, max: undefined },
  });
  const p = update.next.scenes[0].parameters[0];
  assert.equal("min" in p || "max" in p, false);
});
