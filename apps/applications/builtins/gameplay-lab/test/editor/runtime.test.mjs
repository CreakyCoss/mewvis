import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture, full } from "../helpers.mjs";
const { editor: e, createEditor, core, graph, grid, travel, area } = full();
function play(source, editor = e) {
  const doc =
    typeof source === "string" ? fixture(source + ".example.json") : source;
  const plan = editor.compile(doc);
  const begin = editor.start(plan, { runId: "a", seed: 198 });
  let run = begin.run;
  const input = (id) =>
    editor.commands(plan, run).find((c) => c.input.ruleId === id)?.input;
  function send(id, targets) {
    const cmd = input(id);
    assert.ok(cmd, id);
    const result = editor.step(plan, run, targets ? { ...cmd, targets } : cmd);
    assert.ok(result.ok, id + ":" + result.error?.message);
    run = result.run;
    return result.records[0];
  }
  function tick(ticks) {
    const result = editor.advance(plan, run, { ticks });
    run = result.run;
    return result;
  }
  const query = () => editor.query(plan, run);
  const entity = (id) => query().entities.find((e) => e.id === id);
  return {
    get run() {
      return run;
    },
    plan,
    input,
    send,
    tick,
    query,
    entity,
    begin,
  };
}
test("same document passes through three scenes with no UI, intentional edits isolate runs", () => {
  const doc = fixture("game.example.json");
  for (const fee of [7, 3]) {
    doc.scenes[0].parameters[0].value = fee;
    const p = play(doc);
    p.send("walk");
    assert.equal(p.entity("merchant-01").attrs.funds, 48 - fee);
    for (const id of ["depart", "build", "depart", "climb"]) p.send(id);
    assert.equal(p.run.result.outcome, "success");
  }
});
test("terminal opening in graph-only game is resolved without player or editor views", () => {
  const doc = fixture("game.example.json");
  doc.scenes = [doc.scenes[2]];
  doc.entrySceneId = "ferry";
  delete doc.requires.grid;
  doc.scenes[0].root.children[0].props.entry.id = "beacon";
  const isolated = createEditor({ modules: [graph, core] });
  const p = play(doc, isolated);
  assert.equal(p.run.result.outcome, "success");
  assert.equal(
    p.begin.records[0].events.filter((x) => x === "graph.entered").length,
    1,
  );
  assert.equal(isolated.commands(p.plan, p.run).length, 0);
  assert.throws(() => e.commands(p.plan, p.run), /不匹配/);
});
for (const [n, s, supplies, integrity] of [
  [1, 2, 7, 2],
  [2, 1, 7, 2],
  [1, 1, 9, 3],
  [2, 2, 5, 1],
]) {
  test("spawn/kill/escape · " + n + "/" + s, () => {
    const doc = fixture("objects.example.json");
    doc.scenes[0].parameters[0].value = n;
    doc.scenes[0].parameters[1].value = s;
    const p = play(doc);
    p.send("start");
    p.send("advance");
    assert.deepEqual(p.entity("valley").attrs, {
      started: true,
      supplies,
      integrity,
    });
    assert.equal(
      p.query().entities.some((x) => x.prototypeId),
      false,
    );
  });
}
for (const { name, inputs, expect } of fixture("timing.cases.json").cases) {
  test(name, () => {
    const p = play("timing");
    for (const [i, item] of inputs.entries()) {
      if (item.command) p.send(item.command);
      else assert.equal(p.tick(item.ticks).completed, item.ticks);
      for (const [k, v] of Object.entries(expect[i])) {
        const val =
          k === "outcome"
            ? p.run.result?.outcome
            : k === "bells"
              ? p.entity("field").attrs.bells
              : p.entity(k).attrs.life;
        assert.equal(val, v, k + " step " + i);
      }
    }
  });
}
test("cross-module capabilities and two task domains survive a scene round trip", () => {
  const p = play("registration");
  p.send("goto-yard");
  assert.equal(p.entity("worker").attrs.moved, true);
  p.send("start");
  p.tick(400);
  p.send("leave");
  p.tick(799);
  assert.equal(p.run.globals.built, false);
  p.tick(1);
  assert.equal(p.run.globals.built, true);
  p.send("return");
  assert.equal(p.query().sceneTick, 400);
  assert.equal(p.entity("worker").attrs.trained, false);
  p.tick(800);
  assert.equal(p.entity("worker").attrs.trained, true);
  assert.equal(p.run.tick, 2000);
});
test("tick batch only commits successful prefix and rolls back RNG, queue, values and time", () => {
  const g = fixture("timing.example.json");
  const r = g.scenes[0].rules.find((r) => r.id === "ring");
  r.then.push({
    type: "core.randomInt",
    args: { target: { ref: "attr", of: "self", id: "bells" }, min: 5, max: 3 },
  });
  const p = play(g),
    before = p.run;
  const r1 = p.tick(60);
  assert.equal(r1.ok, false);
  assert.equal(r1.completed, 19);
  assert.equal(p.run.tick, 19);
  assert.equal(p.run.rng, before.rng);
  assert.equal(p.entity("field").attrs.bells, 0);
});
test("selection order, no replacement, manual identity, rollback and stale clicks", () => {
  const p = play("selection");
  const pick = p.input("nearest");
  assert.deepEqual(
    e.options(p.plan, p.run, pick).candidates.map((t) => t.id),
    [2, 3, 1],
  );
  p.send("nearest");
  assert.equal(p.entity(2).attrs.life, 1);
  assert.equal(p.entity(1).attrs.life, 2);
  assert.equal(e.step(p.plan, p.run, pick).run, p.run);
  const areaRun = play("selection");
  areaRun.send("area");
  assert.deepEqual(
    [1, 2, 3, 4].map((id) => areaRun.entity(id).attrs.life),
    [1, 1, 1, 2],
  );
  const q = play("selection");
  const first = q.run.rng;
  for (let i = 0; i < 4; i++) e.options(q.plan, q.run, q.input("random"));
  assert.equal(q.run.rng, first);
  const ids = q.send("random").selected.map((x) => x.id);
  assert.equal(new Set(ids).size, 2);
  assert.deepEqual(
    ids,
    play("selection")
      .send("random")
      .selected.map((x) => x.id),
  );
  const card = (id) => ({ kind: "instance", id });
  for (const ids of [[5], [5, 5], [5, 8], [5, 6, 7]]) {
    const r = e.step(q.plan, q.run, {
      ...q.input("discard-two"),
      targets: ids.map(card),
    });
    assert.equal(r.run, q.run);
    assert.equal(r.ok, false);
  }
  const trace = q.send("discard-two", [7, 5].map(card));
  assert.deepEqual(
    trace.selected.map((x) => x.id),
    [5, 7],
  );
  assert.equal(q.entity(7).parent, "discard");
  assert.equal(q.entity(6).parent, "hand");
});
test("stable sorting and card transfer", () => {
  const p = play("sorting", createEditor({ modules: [core] }));
  assert.deepEqual(
    [1, 2, 3].map(() => p.send("process").selected[0].id),
    [3, 4, 1],
  );
  assert.equal(p.entity(2).parent, "inbox");
});
test("fork retains state, locks old input and never reruns scene entry", () => {
  const p = play("patrol"),
    cmd = p.input("patrol-step");
  const fork = e.fork(p.plan, p.run, { runId: "b" });
  assert.deepEqual({ ...fork, runId: "a" }, p.run);
  assert.equal(e.step(p.plan, fork, cmd).ok, false);
  const res = p.send("patrol-step");
  assert.equal(res.draws.length, 1);
  assert.ok(res.events.includes("grid.arrived"));
});
