import test from "node:test";
import assert from "node:assert/strict";
import { full } from "../helpers.mjs";
const {
  editor,
  board,
  towerDefense,
  story,
  createTemplateCatalog,
  createCreation,
  createRunSession,
  replay,
  byId,
  nodes,
} = full(`
export * from "./templates"
export * from "./app/projects/creation"
export * from "./app/play/run-session"
export * from "./app/play/replay"`);
const catalog = createTemplateCatalog([board, towerDefense, story]);
const create = createCreation(editor, catalog);
function launch(id, inputs = {}, transform = (g) => g) {
  const game = transform(catalog.game(id, inputs).game);
  assert.deepEqual(editor.validate(game, "run").diagnostics, []);
  return createRunSession(editor, { name: id, game, assets: [] }, 25);
}
const cmd = (s, id) => s.read().commands.find((c) => c.input.ruleId === id);
const play = (s, id) => {
  const c = cmd(s, id);
  assert.ok(c, "找不到操作 " + id);
  assert.equal(c.disabled, undefined, c.label);
  const r = s.send(c.input);
  assert.equal(r.status, "played", r.reason);
};
const actor = (s, id) => byId(s.read().projection.entities, id);
const gate = (s) => actor(s, "valley").attrs;
function fight(s, wave, auto = false) {
  play(s, "start-wave");
  assert.equal(gate(s).wave, wave);
  assert.equal(gate(s).remaining, wave === 1 ? 1 : 2);
  for (let i = 0; i < 8 && gate(s).remaining && !s.current().result; i++) {
    if (auto) {
      const tick = cmd(s, "advance-wave");
      assert.equal(s.read().commands.filter((c) => !c.disabled).length, 1);
      s.automate(tick.input);
      s.frame(0);
      s.frame(820);
    } else play(s, "advance-wave");
  }
  assert.equal(gate(s).remaining, 0);
}
test("tower · one price drives display, guard and deduction", () => {
  const s = launch("tower-defense");
  const id = "build-center-tower";
  assert.match(cmd(s, id).label, /4 补给/);
  play(s, id);
  assert.equal(gate(s).supplies, 1);
  const poor = launch("tower-defense", { starting: 3 });
  assert.ok(cmd(poor, id).disabled);
  assert.equal(poor.send(cmd(poor, id).input).status, "blocked");
  assert.equal(gate(poor).supplies, 3);
});
test("tower · invest rewards to win three waves and replay without a view", () => {
  const s = launch("tower-defense");
  for (const [i, t] of ["north", "south", "center"].entries()) {
    play(s, "build-" + t + "-tower");
    assert.equal(actor(s, t + "-tower").attrs.built, 1);
    fight(s, i + 1);
  }
  assert.deepEqual(gate(s), {
    integrity: 3,
    remaining: 0,
    supplies: 5,
    wave: 3,
  });
  assert.equal(s.current().result.outcome, "success");
  const replayed = replay(editor, s.source, s);
  assert.equal(replayed.blocked, undefined);
  assert.deepEqual(gate(replayed.session), gate(s));
  assert.equal(s.read().commands.length, 0);
});
test("tower · no defenses, two waves, collapse with no rewards", () => {
  const s = launch("tower-defense");
  fight(s, 1);
  fight(s, 2);
  assert.deepEqual(gate(s), {
    integrity: 0,
    remaining: 0,
    supplies: 5,
    wave: 2,
  });
  assert.equal(s.current().result.outcome, "failure");
  assert.equal(
    s.read().projection.entities.filter((e) => e.prototypeId).length,
    0,
  );
});
test("tower · radius zero, lethal strike at the gate, and no double resolution", () => {
  function altered(radius) {
    return launch("tower-defense", {}, (g) => {
      const sc = g.scenes[0];
      byId(sc.parameters, "north-tower-range").value = radius;
      byId(sc.parameters, "north-tower-power").value = 2;
      byId(nodes(sc.root), "north-tower").props.x = 9;
      return g;
    });
  }
  for (const [range, integrity, supplies] of [
    [0, 2, 2],
    [1, 3, 4],
  ]) {
    const s = altered(range);
    play(s, "build-north-tower");
    fight(s, 1);
    assert.equal(gate(s).integrity, integrity);
    assert.equal(gate(s).supplies, supplies);
  }
});
test("tower · automatic single action and manual rounds resolve identically", () => {
  const [a, b] = [false, true].map((automatic) => {
    const s = launch("tower-defense", { starting: 3 });
    play(s, "build-north-tower");
    fight(s, 1, automatic);
    return s;
  });
  assert.deepEqual(gate(a), gate(b));
  assert.deepEqual(
    a.history().map((r) => r.label),
    b.history().map((r) => r.label),
  );
  b.frame(1750);
  assert.equal(b.read().auto, false);
});
for (const [ending, outcome, ids] of [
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
])
  test("story · " + ending, () => {
    const s = launch("story");
    for (const id of ids) play(s, id);
    assert.equal(actor(s, "story").state.current, ending);
    assert.equal(s.current().result.outcome, outcome);
    assert.equal(s.read().commands.length, 0);
  });
test("story · requires evidence and stamina, free exit remains usable", () => {
  const s = launch("story", { stairs: 2 });
  assert.match(cmd(s, "walk-road").label, /2 潮汐/);
  play(s, "walk-road");
  assert.equal(actor(s, "story").attrs.tide, 3);
  const low = launch("story", { stairs: 2, tide: 1 });
  assert.ok(cmd(low, "walk-road").disabled);
  play(low, "board-boat");
  assert.ok(cmd(low, "show-ledger").disabled);
  play(low, "ferry-withdraw");
  assert.equal(low.current().result.outcome, "success");
});
test("story · terminal entry and hand changed branch use normal graph activation", () => {
  const s = launch("story", { entry: "truth" });
  assert.equal(s.current().result.outcome, "success");
  assert.equal(
    s.initial.records
      .flatMap((t) => t.events)
      .filter((e) => e === "graph.entered").length,
    1,
  );
  const custom = launch(
    "story",
    {},
    (game) =>
      editor.apply(game, {
        type: "setProperty",
        sceneId: "story",
        nodeId: "board-boat",
        key: "target",
        value: { ref: "node", id: "grounded" },
      }).next,
  );
  play(custom, "board-boat");
  assert.equal(custom.current().result.outcome, "failure");
});
test("all three factories insert into one project twice, with isolated assets and shared definitions", async () => {
  let content = await create.create();
  for (const templateId of [
    "board",
    "tower-defense",
    "story",
    "tower-defense",
    "story",
    "board",
  ]) {
    const { command, assets } = await create.scene(content, { templateId });
    const result = editor.apply(content.game, command);
    assert.equal(
      result.status,
      "ready",
      JSON.stringify(result.diagnostics.slice(0, 3)),
    );
    assert.equal(
      result.playable,
      true,
      JSON.stringify(result.diagnostics.slice(0, 3)),
    );
    content = { ...content, game: result.next, assets };
    const game = { ...content.game, entrySceneId: command.newSceneId };
    const s = createRunSession(editor, { ...content, game }, 4);
    if (templateId === "tower-defense") fight(s, 1);
    else play(s, templateId === "story" ? "board-boat" : "walk");
  }
  assert.equal(content.game.scenes.length, 7);
  assert.equal(content.assets.length, 10);
  assert.equal(new Set(content.assets.map((a) => a.path)).size, 5);
});
