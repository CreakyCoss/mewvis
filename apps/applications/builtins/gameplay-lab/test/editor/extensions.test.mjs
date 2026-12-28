import test from "node:test";
import assert from "node:assert/strict";
import { fixture, full } from "../helpers.mjs";
const { editor, createEditor, core, grid, graph } = full();

test("inspection and validation agree on the actor's capabilities and domain", () => {
  const game = fixture("game.example.json");
  const sceneId = "quay";
  const inspect = (kind, id) => editor.inspect(game, { kind, id, sceneId });
  const actor = inspect("node", "merchant-01");
  const root = inspect("node", "root");
  const global = editor.inspect(game, { kind: "game", id: "game" });
  const has = (info, type) => info.behaviors.some((d) => d.type === type);
  assert.deepEqual(inspect("rule", "walk").behaviors, actor.behaviors);
  assert.deepEqual(
    editor.inspect(game, { kind: "scene", id: sceneId }).behaviors,
    root.behaviors,
  );
  assert.ok(Object.isFrozen(actor.behaviors));
  for (const type of [
    "grid.move",
    "grid.step",
    "travel.blink",
    "grid.distance",
  ]) {
    assert.ok(has(actor, type), type);
    assert.ok(!has(root, type), type);
  }
  assert.deepEqual(
    actor.behaviors
      .filter((d) => d.type === "grid.distance")
      .map((d) => d.kind)
      .sort(),
    ["condition", "query"],
  );
  assert.ok(has(global, "core.timer"));
  assert.ok(!has(global, "core.spawn"));
  assert.ok(!has(global, "core.command"));
  assert.ok(has(root, "core.command"));
  game.scenes[0].rules[0].ownerId = "root";
  const rule = inspect("rule", "walk");
  assert.deepEqual(rule.behaviors, root.behaviors);
  assert.ok(rule.diagnostics.some((d) => d.code === "MISSING_CAPABILITY"));
});
test("prototype inspection offers instance capabilities without fixed children", () => {
  const game = fixture("objects.example.json");
  const p = editor.inspect(game, { kind: "prototype", id: "runner" });
  assert.equal(p.definition.type, "grid.actor");
  assert.deepEqual(p.children, []);
  assert.ok(p.behaviors.some((d) => d.type === "travel.blink"));
  const rule = editor.inspect(game, {
    kind: "rule",
    id: "step",
    prototypeId: "runner",
  });
  assert.deepEqual(p.behaviors, rule.behaviors);
});
test("the registered builtins expose the documented domains and capabilities", () => {
  const { modules } = fixture("builtins.catalog.json");
  const catalog = createEditor({ modules: [core, grid, graph] }).describe();
  assert.equal(
    catalog.definitions.length,
    modules.flatMap((m) => m.definitions).length,
  );
  for (const m of modules) {
    assert.equal(catalog.modules[m.id], m.major);
    for (const { kind, name, ...info } of m.definitions) {
      const d = catalog.definitions.find(
        (d) => d.kind === kind && d.type === m.id + "." + name,
      );
      assert.ok(d, name);
      for (const [k, v] of Object.entries(info))
        assert.deepEqual(
          d[k] ?? (k === "provides" ? [] : undefined),
          v,
          d.type + "." + k,
        );
    }
  }
});
function runWithAction(action) {
  const extra = {
    id: "custom",
    major: 1,
    requires: { core: 1 },
    definitions: [
      {
        type: "custom.transfer",
        label: "test",
        kind: "action",
        domain: "scene",
        ...action,
      },
    ],
  };
  const editor = createEditor({ modules: [core, extra] });
  const game = editor.createBlank();
  game.requires.custom = 1;
  const s = game.scenes[0];
  s.attributes = [{ type: "integer", id: "score", label: "分数" }];
  s.root.initial = { score: 0 };
  s.rules.push({
    id: "earn",
    ownerId: "root",
    on: { type: "core.command", args: {} },
    then: [
      {
        type: "core.add",
        args: { target: { ref: "attr", of: "self", id: "score" }, delta: 2 },
      },
      { type: "custom.transfer", args: {} },
    ],
  });
  const plan = editor.compile(game);
  const { run } = editor.start(plan, { runId: "first", seed: 2 });
  const [cmd] = editor.commands(plan, run);
  assert.ok(!cmd.disabled);
  return { before: run, after: editor.step(plan, run, cmd.input) };
}
test("read-only views reject direct mutation and invalidation rolls back all effects", () => {
  const { before, after } = runWithAction({
    execute(c) {
      assert.equal(c.entity().attrs.score, 2);
      for (const e of [c.self, c.entity(), c.entities[0], c.find("root")]) {
        assert.ok(Object.isFrozen(e));
        assert.ok(Object.isFrozen(e.attrs));
        assert.ok(Object.isFrozen(e.props));
      }
      c.random(1, 6);
      c.entity().attrs.score = 20;
    },
  });
  assert.equal(after.ok, false);
  assert.match(after.error.message, /read only|readonly|immutable/i);
  assert.equal(after.run, before);
  assert.equal(after.run.scenes[0].entities[0].attrs.score, 0);
  assert.deepEqual(after.records, []);
});
test("preflight runs at the actual action boundary and cannot be skipped with direct step", () => {
  const { before, after } = runWithAction({
    preflight(c) {
      if (c.entity().attrs.score === 2) throw new Error("score exceeded");
    },
    execute() {
      assert.fail("must not run");
    },
  });
  assert.equal(after.run, before);
  assert.match(after.error.message, /score exceeded/);
});
test("reading again after a legal state change observes the provisional effect", () => {
  const { after } = runWithAction({
    execute(c) {
      const original = c.entity();
      c.state(original, { moved: true });
      c.write({ ref: "attr", of: "self", id: "score" }, 8);
      assert.equal(original.state.moved, undefined);
      assert.equal(original.attrs.score, 2);
      assert.equal(c.entity().state.moved, true);
      assert.equal(c.find("root").attrs.score, 8);
    },
  });
  assert.equal(after.ok, true, after.error?.message);
  assert.equal(after.records[0].changes.length, 3);
});
