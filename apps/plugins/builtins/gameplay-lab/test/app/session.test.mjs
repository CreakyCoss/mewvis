import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";
import { createProjectHost } from "../host-fixture.mjs";
import { courier } from "../fixtures/courier.mjs";
const {
  editor,
  createEditSession,
  createCreation,
  createRepository,
  createTemplateCatalog,
  board,
} = full(`
export * from "./templates"
export * from "./app/projects/repository"
export * from "./app/projects/creation"
export * from "./app/workbench/edit-session"
`);
function setup(save = async () => ({ workspace: { id: "a" }, base: {} })) {
  const content = {
    game: fixture("game.example.json"),
    name: "练习",
    assets: [],
  };
  return createEditSession(editor, {
    content,
    opened: { workspace: { id: "a" }, base: {}, content, diagnostics: [] },
    repository: { save },
  });
}
const fee = (value) => ({
  type: "setParameter",
  scope: "scene",
  sceneId: "quay",
  id: "fee",
  value,
});
const submit = (s, value, group) => s.submit(s.read().stamp, fee(value), group);
const price = (c) => c.game.scenes[0].parameters[0].value;
test("undo-saved: disk baseline follows content and revisions remain monotonic", async () => {
  const s = setup();
  assert.equal(submit(s, 3).status, "accepted");
  await s.save();
  s.undo();
  assert.equal(s.read().dirty, true);
  s.redo();
  assert.equal(s.read().stamp.revision, 3);
  assert.equal(s.read().dirty, false);
  assert.equal(submit(s, 3).status, "unchanged");
  assert.equal(s.read().past, 1);
});
for (const [what, after, expected] of [
  ["save-while-editing", (s) => submit(s, 5), 5],
  ["undo-before-ack", (s) => s.undo(), 7],
]) {
  test(what, async () => {
    let done, disk;
    const gate = new Promise((r) => (done = r));
    const s = setup(async (w, b, content) => {
      await gate;
      disk = content;
      return { workspace: w, base: {} };
    });
    submit(s, 3);
    const pending = s.save();
    after(s);
    done();
    await pending;
    assert.equal(price(disk), 3);
    assert.equal(price(s.read().current), expected);
    assert.equal(s.read().dirty, true);
  });
}
test("late-save · closing an old session does not overwrite its replacement", async () => {
  const a = setup(),
    b = setup();
  submit(a, 3);
  const saving = a.save();
  await Promise.resolve();
  const close = a.close();
  submit(b, 4);
  await Promise.all([close, saving]);
  assert.equal(price(b.read().current), 4);
  assert.equal(b.read().dirty, true);
});
test("failed-save · keep content, stop following requests, allow retry", async () => {
  let calls = 0;
  const s = setup(async () => {
    if (++calls === 1) throw Error("full");
    return { workspace: { id: "a" }, base: {} };
  });
  submit(s, 3);
  const saved = await Promise.allSettled([s.save(), s.save()]);
  assert.deepEqual(
    saved.map((x) => x.status),
    ["rejected", "rejected"],
  );
  assert.equal(calls, 1);
  assert.equal(s.read().dirty, true);
  assert.equal(price(s.read().current), 3);
  assert.equal(s.read().past, 1);
  await s.save();
  assert.equal(s.read().dirty, false);
});
test("stale-candidate · focus, revision and grouped edits", () => {
  const s = setup(),
    stamp = s.read().stamp;
  const p = s.preview(stamp, fee(3));
  assert.equal(p.status, "review");
  s.focus({ kind: "node", sceneId: "quay", id: "merchant-01" });
  assert.equal(s.accept(p.ticket).status, "stale");
  assert.equal(s.submit(stamp, fee(50)).status, "stale");
  assert.equal(s.read().past, 0);
  submit(s, 4, "price");
  submit(s, 3, "price");
  s.endGroup("price");
  assert.equal(s.read().past, 1);
  s.undo();
  assert.equal(price(s.read().current), 7);
  submit(s, 6);
  assert.equal(s.read().future, 0);
});
test("save-incomplete · disconnected targets are draft-only", async () => {
  const s = setup();
  s.submit(s.read().stamp, {
    type: "unbindProperty",
    sceneId: "ferry",
    nodeId: "climb",
    key: "target",
  });
  assert.equal(s.read().canPlay, false);
  assert.equal(s.read().canSave, true);
  await s.save();
  assert.equal(s.read().dirty, false);
  assert.throws(() => editor.compile(s.read().current.game));
});
test("asset-undo · resource version and imported game are one undo boundary", async () => {
  const c = createCreation(editor, createTemplateCatalog([board]));
  const content = await c.create({ templateId: "board" });
  const s = createEditSession(editor, { content });
  const p = s.prepare(
    s.read().stamp,
    await c.scene(content, { templateId: "board" }),
  );
  assert.equal(p.status, "review");
  assert.equal(s.read().current.game.scenes.length, 1);
  assert.equal(s.accept(p.ticket).status, "accepted");
  assert.equal(s.read().current.assets.length, 4);
  assert.equal(s.read().current.game.scenes.length, 2);
  s.undo();
  assert.equal(s.read().dirty, false);
  assert.equal(s.read().current.assets, content.assets);
  assert.equal(s.read().past, 0);
  s.replaceAsset(
    s.read().stamp,
    content.assets[0].id,
    new Blob(["new"], { type: "image/webp" }),
  );
  assert.equal(s.read().current.game, content.game);
  assert.equal(s.read().dirty, true);
  s.undo();
  assert.equal(s.read().dirty, false);
});
test("preview-save · generate once, play, edit, interrupted publish, retry and reopen without factory", async () => {
  const h = await createProjectHost();
  try {
    let calls = 0,
      fail = true;
    const counted = {
      ...courier,
      game: {
        build(req) {
          calls++;
          return courier.game.build(req);
        },
      },
    };
    const repo = createRepository(
      editor,
      h.data.workspaces,
      {
        ...h.files,
        async writeText(...args) {
          if (fail) throw Error("full");
          return h.files.writeText(...args);
        },
      },
      h.data.storage,
    );
    const content = await createCreation(
      editor,
      createTemplateCatalog([counted]),
    ).create({ templateId: "river-mail" });
    const c = editor.compile(content.game),
      start = editor.start(c, { runId: "trial", seed: 7 }).run;
    const input = editor
      .commands(c, start)
      .find((x) => x.input.ruleId === "go-right").input;
    const during = editor.step(c, start, input).run;
    const s = createEditSession(editor, { repository: repo, content });
    s.submit(s.read().stamp, {
      type: "setParameter",
      scope: "scene",
      sceneId: "delivery",
      id: "cost",
      value: 3,
    });
    const as = { parent: h.projectsPath, folder: "旅程" };
    await assert.rejects(s.save(as), /full/);
    assert.equal(s.read().dirty, true);
    fail = false;
    const receipt = await s.save(as);
    const opened = await repo.open(receipt.workspace.id);
    const actor = (run) =>
      editor.query(c, run).entities.find((e) => e.id === "courier");
    const actual = {
      factoryCalls: calls,
      initial: actor(start).attrs.energy,
      afterStep: actor(during).attrs.energy,
      editedCost: price(s.read().current),
      savedCost: price(opened.content),
      savedInitial:
        opened.content.game.scenes[0].root.children[0].children.find(
          (e) => e.id === "courier",
        ).initial.energy,
    };
    assert.deepEqual(actual, fixture("app.cases.json").sessions[0].expect);
    assert.equal(s.read().dirty, false);
    assert.ok(opened.content.assets[0].blob.size);
    assert.ok(editor.compile(opened.content.game));
  } finally {
    await h.close();
  }
});
