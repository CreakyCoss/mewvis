import test from "node:test";
import assert from "node:assert/strict";
import { full } from "../helpers.mjs";
const { editor, board, createTemplateCatalog, createCreation } = full(
  'export * from "./templates";export * from "./app/projects/creation"',
);
const catalog = createTemplateCatalog([board]),
  creation = createCreation(editor, catalog);
test("independent catalog inputs, duplicate entry and factory validation", () => {
  assert.throws(() => createTemplateCatalog([board, board]));
  assert.throws(() =>
    createTemplateCatalog([{ manifest: board.manifest, game: board.game }]),
  );
  assert.throws(() => catalog.game("board", { turns: 0 }));
  assert.throws(() => catalog.game("board", { missing: 2 }));
  assert.throws(() =>
    createTemplateCatalog([
      { ...board, game: { build: () => ({ kind: "scene" }) } },
    ]).game("board"),
  );
  const a = catalog.game("board"),
    b = catalog.game("board");
  a.game.scenes[0].parameters[0].value = 4;
  assert.equal(b.game.scenes[0].parameters[0].value, 10);
});
for (const [turns, goal, path, funds, outcome] of [
  [6, 85, "1222212", 84, "failure"],
  [6, 84, "1222212", 84, "success"],
  [7, 85, "1222212", 91, "success"],
  [6, 85, "112122", 88, "success"],
]) {
  test("river contracts · " + [turns, goal, path], async () => {
    const content = await creation.create({
      templateId: "board",
      inputs: { turns, goal },
    });
    const c = editor.compile(content.game);
    let run = editor.start(c, { runId: "a", seed: 0 }).run;
    for (const ch of path) {
      if (run.result) break;
      const cmd = editor
        .commands(c, run)
        .find((q) => q.input.ruleId === (ch === "1" ? "walk" : "hurry"));
      const r = editor.step(c, run, cmd.input);
      assert.equal(r.ok, true);
      run = r.run;
    }
    const state = editor.query(c, run).entities.at(-1).attrs;
    assert.equal(state.funds, funds);
    assert.equal(run.result.outcome, outcome);
    assert.equal(state["pier-order"], 1);
    assert.equal(state["guild-order"], 1);
  });
}
test("insert twice, distinct game references, no new physical image for identical content", async () => {
  const content = await creation.create({ templateId: "board" });
  let state = content;
  for (let i = 0; i < 2; i++) {
    const next = await creation.scene(state, { templateId: "board" });
    const res = editor.apply(state.game, next.command);
    assert.equal(res.status, "ready", JSON.stringify(res.diagnostics));
    state = { ...state, game: res.next, assets: next.assets };
  }
  assert.equal(state.game.scenes.length, 3);
  assert.equal(new Set(state.game.scenes.map((s) => s.id)).size, 3);
  assert.equal(new Set(state.assets.map((a) => a.path)).size, 2);
  assert.equal(new Set(state.assets.map((a) => a.id)).size, 6);
  const edit = editor.apply(state.game, {
    type: "setParameter",
    sceneId: "board-2",
    scope: "scene",
    id: "fee",
    value: 15,
  });
  assert.deepEqual(
    edit.next.scenes.map((s) => s.parameters.find((p) => p.id === "fee").value),
    [3, 15, 3],
  );
});
