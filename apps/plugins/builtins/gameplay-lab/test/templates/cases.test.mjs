import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";
import { courier } from "../fixtures/courier.mjs";
const {
  editor: e,
  createTemplateCatalog,
  createCreation,
} = full('export * from "./templates";export * from "./app/projects/creation"');
const catalog = createTemplateCatalog([courier]);
const cases = fixture("templates.cases.json").cases;
for (const c of cases)
  test(c.name, async () => {
    const { expect } = c;
    if (c.entry === "scene") {
      assert.throws(
        () =>
          catalog.scene(
            "river-mail",
            { sceneId: "new-leg", bindings: c.bindings ?? {} },
            c.inputs,
          ),
        { code: expect.error },
      );
      return;
    }
    if (expect.error) {
      assert.throws(() => catalog.game("river-mail", c.inputs), {
        code: expect.error,
      });
      return;
    }
    const game =
      c.entry === "project"
        ? fixture("template-project/project.json").game
        : catalog.game("river-mail", c.inputs).game;
    const plan = e.compile(game);
    let run = e.start(plan, { runId: "game", seed: 1 }).run,
      steps = 0;
    const reports = [];
    let blocked;
    for (const cmd of c.commands) {
      const command = e.commands(plan, run).find((x) => x.input.ruleId === cmd);
      assert.ok(command, cmd);
      const r = e.step(plan, run, command.input);
      if (!r.ok) {
        blocked = r.error.message;
        assert.equal(r.run, run);
        break;
      }
      run = r.run;
      reports.push(...r.records.flatMap((x) => x.reports));
      if (cmd.startsWith("go-")) steps++;
    }
    assert.equal(steps, expect.steps);
    assert.equal(run.sceneId, expect.scene);
    assert.equal(run.result?.outcome, expect.result);
    if (expect.blocked) assert.match(blocked, /位置|地图/);
    else assert.equal(blocked, undefined);
    if (expect.report) assert.ok(reports.includes(expect.report));
    if (expect.energyByScene)
      for (const [scene, value] of Object.entries(expect.energyByScene)) {
        assert.equal(
          run.scenes
            .find((s) => s.id === scene)
            .entities.find((e) => e.id === "courier").attrs.energy,
          value,
        );
      }
    if (expect.energy !== undefined) {
      const actor = e.query(plan, run).entities.find((e) => e.id === "courier");
      assert.deepEqual(
        [actor.attrs.energy, actor.state.x, actor.state.y],
        [expect.energy, expect.x, expect.y],
      );
    }
  });
test("template entry can be inserted with an explicit return binding, including a background", async () => {
  const creator = createCreation(e, catalog);
  const blank = await creator.create();
  const prepared = await creator.scene(blank, {
    templateId: "river-mail",
    bindings: { returnTo: { ref: "scene", id: "start" } },
  });
  const result = e.apply(blank.game, prepared.command);
  assert.equal(result.status, "ready", JSON.stringify(result.diagnostics));
  assert.equal(result.next.scenes.length, 2);
  assert.equal(prepared.assets[0].id, "bank");
});
