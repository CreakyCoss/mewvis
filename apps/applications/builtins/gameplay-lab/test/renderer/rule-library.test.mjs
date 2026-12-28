import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";
const { blank, paidRule, routes, batch, cases } = fixture(
  "rule-library.cases.json",
);
const { editor, createEditHost, createEditSession, planEntry } = full(`
export * from "./renderer/rule-library"
export * from "./app/workbench/edit-session"
export * from "./app/workbench/edit-host"`);
const node = ({ sceneId, ownerId }) => ({ kind: "node", sceneId, id: ownerId });
function setup(base, target) {
  const game = structuredClone(blank),
    scene = game.scenes[0];
  const add = batch.commands.map((c) => c.rule);
  if (base === "applied") scene.rules = structuredClone(add);
  if (base === "right-only") scene.rules = [structuredClone(add[3])];
  if (base === "paid") scene.rules = [structuredClone(paidRule)];
  const count = base === "one-route" ? 1 : base === "two-routes" ? 2 : 0;
  scene.root.children[0].children.push(
    ...structuredClone(routes.slice(0, count)),
  );
  const session = createEditSession(editor, {
    content: { game, name: "练习", assets: [] },
  });
  const host = createEditHost(editor, session);
  host.focus(node(target));
  return { host, session };
}
for (const c of cases)
  test(c.name, () => {
    const { host, session } = setup(c.base, c.target);
    const snap = host.read(),
      before = snap.game.scenes[0].rules.length;
    const plan = planEntry(snap, c.item, c.input);
    let { state } = plan;
    if (state === "ready") {
      if (c.afterPreview) {
        const review = host.preview(snap.stamp, plan.command);
        assert.equal(review.status, "review");
        if (c.afterPreview.selection)
          host.focus(node(c.afterPreview.selection));
        else {
          host.submit(snap.stamp, { type: "setTitle", title: "新版本" });
          session.undo();
        }
        state = host.accept(review.ticket).status;
      } else {
        if (c.invalidLastId)
          plan.command.commands.at(-1).rule.id =
            plan.command.commands[0].rule.id;
        const reply = host.submit(snap.stamp, plan.command);
        if (reply.status !== "accepted") state = reply.status;
      }
    }
    const rules = host.read().game.scenes[0].rules;
    const result = {
      state,
      added: rules.length - before,
      history: session.read().past,
    };
    if (c.expect.route) result.route = rules.at(-1).then[0].args.route.id;
    assert.deepEqual(result, c.expect);
    if (result.added) {
      const p = editor.compile(host.read().game);
      let run = editor.start(p, { seed: 1, runId: "run" }).run;
      const command = editor
        .commands(p, run)
        .find((c) => c.input.ruleId === rules.at(-1).id);
      assert.equal(command.disabled, undefined);
      const step = editor.step(p, run, command.input);
      assert.equal(step.ok, true, step.error?.message);
      assert.equal(
        editor
          .query(p, step.run)
          .entities.find((e) => e.id === c.target.ownerId).state.x,
        c.expect.route === "b" ? 1 : 2,
      );
      session.undo();
      assert.deepEqual(host.read().game, snap.game);
      session.redo();
      assert.deepEqual(host.read().game.scenes[0].rules, rules);
    }
  });
test("review adds only missing directions and leaves existing actions intact", () => {
  const { host, session } = setup("right-only", {
    sceneId: "lab",
    ownerId: "unit9",
  });
  const s = host.read(),
    plan = planEntry(s, "free-step");
  assert.equal(plan.state, "review");
  assert.equal(plan.rules.length, 3);
  const prior = s.game.scenes[0].rules[0];
  const review = host.preview(s.stamp, plan.command);
  assert.equal(session.read().past, 0);
  host.accept(review.ticket);
  const rules = host.read().game.scenes[0].rules;
  assert.equal(rules.length, 4);
  assert.deepEqual(rules[0], prior);
  assert.equal(session.read().past, 1);
});
test("landing rules require an explicit attribute even if only one is available", () => {
  const { host } = setup("one-route", { sceneId: "lab", ownerId: "a2" });
  const s = host.read();
  assert.equal(planEntry(s, "landing-fee").state, "input");
  const plan = planEntry(s, "landing-fee", { attribute: "points" });
  assert.equal(host.submit(s.stamp, plan.command).status, "accepted");
  host.focus({ kind: "node", sceneId: "lab", id: "unit9" });
  const movement = planEntry(host.read(), "advance");
  host.submit(host.read().stamp, movement.command);
  const p = editor.compile(host.read().game),
    r = editor.start(p, { seed: 1, runId: "turn" }).run;
  const out = editor.step(p, r, editor.commands(p, r)[0].input);
  assert.equal(out.ok, true);
  assert.equal(
    editor.query(p, out.run).entities.find((e) => e.id === "unit9").attrs
      .points,
    0,
  );
});
