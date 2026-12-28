import test from "node:test";
import assert from "node:assert/strict";
import { full } from "../helpers.mjs";
const { editor, createRunSession, replay, samePlaySource } = full(
  'export * from "./app/play/run-session"; export * from "./app/play/replay"',
);
test("idle ticks coalesce, and a single paused tick can be rewound without losing its boundary", () => {
  const game = editor.createBlank();
  game.clock = { ticksPerSecond: 20 };
  const r = createRunSession(editor, { game, name: game.title, assets: [] }, 1);
  for (let i = 0; i < 100; i++) r.advance(20);
  assert.equal(r.history().length, 1);
  assert.equal(r.read().steps, 0);
  r.pause();
  const id = r.current().runId;
  r.stepBackTick();
  assert.notEqual(r.current().runId, id);
  assert.equal(r.current().tick, 1999);
  assert.equal(r.read().paused, true);
  r.stepTick();
  assert.equal(r.current().tick, 2000);
  r.rewind();
  assert.equal(r.current().tick, 0);
  assert.equal(r.history().length, 0);
});

test("repeating clocks group effects, replay exactly and retain every trace", () => {
  const game = editor.createBlank();
  game.clock = { ticksPerSecond: 20 };
  game.globals = [{ id: "score", type: "integer", label: "分数", initial: 0 }];
  const target = { ref: "global", id: "score" };
  game.scenes[0].rules = [
    {
      id: "init",
      ownerId: "root",
      on: { type: "core.sceneEntered", args: {} },
      then: [
        {
          type: "core.schedule",
          args: {
            key: "cycle",
            scope: "game",
            policy: "replace",
            times: "forever",
            trigger: { type: "ticks", after: 1, interval: 1 },
          },
        },
      ],
    },
  ];
  game.rules = [
    {
      id: "tick",
      on: { type: "core.timer", args: { scope: "game", key: "cycle" } },
      then: [{ type: "core.add", args: { target, delta: 1 } }],
    },
  ];
  const content = { name: game.title, assets: [], game };
  const run = createRunSession(editor, content, 981);
  for (let i = 0; i < 2000; i++) assert.equal(run.advance(1), 1);
  assert.equal(run.history().length, 100);
  assert.equal(run.history().flatMap((r) => r.records).length, 2000);
  assert.equal(run.current().globals.score, 2000);
  const again = replay(editor, content, run);
  assert.equal(again.blocked, undefined);
  assert.equal(again.session.current().globals.score, 2000);
  assert.equal(again.session.history().length, 100);
  run.pause();
  run.stepBackTick();
  assert.equal(run.current().globals.score, 1999);
  run.stepTick();
  assert.equal(run.current().globals.score, 2000);
});
test("project display name and authoring layout do not change a frozen game version", () => {
  const game = editor.createBlank();
  const content = { game, name: game.title, assets: [] };
  const run = createRunSession(editor, content);
  content.name = "项目新名称";
  game.scenes[0].authoring = { positions: [{ nodeId: "root", x: 120, y: 60 }] };
  assert.equal(samePlaySource(run.source, content), true);
  assert.equal(run.source.game.scenes[0].authoring, undefined);
  game.title = "新游戏";
  assert.equal(samePlaySource(run.source, content), false);
  assert.equal(run.source.game.title, "我的游戏");
});
