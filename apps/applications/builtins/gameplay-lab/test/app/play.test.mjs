import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";
const {
  editor,
  createRunSession,
  createEditSession,
  createPlayHost,
  createEditHost,
  replay,
} = full(`
export * from "./app/play/run-session"
export * from "./app/play/play-host"
export * from "./app/play/replay"
export * from "./app/workbench/edit-session"
export * from "./app/workbench/edit-host"`);
const source = { game: fixture("game.example.json"), assets: [], name: "游戏" };
const fee = (value) => ({
  type: "setParameter",
  id: "fee",
  sceneId: "quay",
  scope: "scene",
  value,
});
const input = (s, id) =>
  s.read().commands.find((c) => c.input.ruleId === id).input;
const money = (s) =>
  s.read().projection.entities.find((x) => x.id === "merchant-01").attrs.funds;
test("two-histories · headless controls, replay, editing, undo and rewind", () => {
  const edit = createEditSession(editor, { content: source });
  const host = createEditHost(editor, edit);
  const original = host.read();
  const old = createRunSession(editor, source, 7);
  const player = createPlayHost(old, original.assets);
  const receipt = player.send(input(player, "walk"));
  assert.equal(receipt.status, "played");
  assert.equal("run" in receipt, false);
  assert.equal("game" in player.read(), false);
  assert.equal(money(old), 41);
  assert.equal(host.submit(original.stamp, fee(3)).status, "accepted");
  assert.equal(original.game.scenes[0].parameters[0].value, 7);
  const r = replay(editor, edit.read().current, old);
  assert.equal(r.blocked, undefined);
  assert.equal(money(r.session), 45);
  r.session.rewind();
  assert.equal(money(r.session), 60);
  assert.equal(host.read().game.scenes[0].parameters[0].value, 3);
  edit.undo();
  assert.equal(host.read().game.scenes[0].parameters[0].value, 7);
  assert.equal(money(old), 41);
});
test("blocked-replay · cannot pay at step 1, preserve original", () => {
  const old = createRunSession(editor, source);
  old.send(input(old, "walk"));
  const r = replay(
    editor,
    { ...source, game: editor.apply(source.game, fee(61)).next },
    old,
  );
  assert.equal(r.blocked.step, 1);
  assert.equal(money(r.session), 60);
  assert.equal(money(old), 41);
});
test("stale-run · old revision cannot be used in another branch or view", () => {
  const s = createRunSession(editor, source),
    prior = input(s, "walk");
  s.send(prior);
  s.rewind();
  assert.equal(prior.revision, s.current().revision);
  assert.equal(s.send(prior).status, "stale");
  assert.equal(money(s), 60);
  const a = createPlayHost(s, {});
  const b = createPlayHost(s, {});
  assert.equal(a.send(input(b, "walk")).status, "played");
  assert.equal(money(b), 41);
});
test("paused time, clock catch-up and same-seed playback are independent of mounting", () => {
  const c = { ...source, game: fixture("timing.example.json") };
  const s = createRunSession(editor, c);
  s.frame(10);
  s.frame(1010);
  assert.equal(s.current().tick, 20);
  s.pause();
  s.frame(9000);
  s.pause(false);
  s.frame(10000);
  assert.equal(s.current().tick, 20);
  s.speed(2);
  s.frame(10000);
  s.frame(10500);
  assert.equal(s.current().tick, 40);
  const r = replay(editor, c, s);
  assert.equal(r.blocked, undefined);
  assert.equal(r.session.current().tick, 40);
});
test("same seed replays dice, changed bounds rewind the divergent step", () => {
  const c = { ...source, game: fixture("patrol.example.json") };
  const s = createRunSession(editor, c, 34);
  assert.equal(s.send(input(s, "patrol-step")).status, "played");
  const ok = replay(editor, c, s);
  assert.deepEqual(
    ok.session.history()[0].records[0].draws,
    s.history()[0].records[0].draws,
  );
  const doc = structuredClone(c.game);
  doc.scenes[0].rules.find((r) => r.id === "patrol-step").then[0].args.max = 7;
  const result = replay(editor, { ...c, game: doc }, s);
  assert.equal(result.blocked.step, 1);
  assert.equal(result.session.history().length, 0);
  assert.equal(result.session.read().steps, 0);
  assert.equal(s.history().length, 1);
});
