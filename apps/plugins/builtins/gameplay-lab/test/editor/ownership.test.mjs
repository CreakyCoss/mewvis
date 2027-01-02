import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";
const { editor } = full();

test("removing a mounted attribute still used by its owner requires resolution", () => {
  const game = fixture("game.example.json");
  const result = editor.apply(game, {
    type: "removeInitial",
    sceneId: "quay",
    nodeId: "merchant-01",
    attributeId: "funds",
  });
  assert.equal(result.status, "needsResolution");
  assert.ok(
    result.diagnostics.some(
      (d) => d.source?.kind === "rule" && d.code === "REFERENCE_IN_USE",
    ),
  );
});
test("fixed-node selection is independent of tree order and omits runtime instances", () => {
  const g = fixture("selection.example.json");
  const scene = g.scenes[0],
    owner = scene.root;
  const map = owner.children.find((c) => c.type === "grid.map");
  const selected = ["zz", "aa"];
  for (const id of selected)
    map.children.unshift({
      id,
      type: "grid.actor",
      name: id,
      props: { x: 0, y: 0 },
    });
  scene.rules.push({
    id: "fixed",
    ownerId: owner.id,
    on: { type: "core.command", args: {} },
    select: {
      from: { type: "nodes", component: "grid.actor" },
      pick: { mode: "player", min: 1, max: 1 },
    },
    then: [{ type: "core.report", args: { message: "picked" } }],
  });
  function candidates() {
    const plan = editor.compile(g),
      { run } = editor.start(plan, { runId: "fixed", seed: 11 });
    const command = editor
      .commands(plan, run)
      .find((c) => c.input.ruleId === "fixed");
    assert.ok(
      run.scenes[0].entities.some(
        (e) => e.type === "grid.actor" && typeof e.id === "number",
      ),
    );
    const result = editor.options(plan, run, command.input).candidates;
    assert.ok(result.every((t) => t.kind === "node"));
    return result.map((t) => t.id);
  }
  const first = candidates();
  assert.deepEqual(first, [...first].sort());
  map.children.reverse();
  assert.deepEqual(candidates(), first);
});
