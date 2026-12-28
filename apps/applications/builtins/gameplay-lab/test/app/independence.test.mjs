import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";
const {
  editor,
  core,
  createEditor,
  createCreation,
  createTemplateCatalog,
  board,
  createEditSession,
  createEditHost,
  createRunSession,
  createPlayHost,
  createTrialHost,
  ledger,
} = full(`
export * from "./templates"
export * from "./app/projects/creation"
export * from "./app/workbench/edit-session"
export * from "./app/workbench/edit-host"
export * from "./app/play/play-host"
export * from "./app/play/run-session"
export * from "./app/play/trial-host"
export * from "./app/play/ledger"`);
const catalog = createTemplateCatalog([board]);
const creation = createCreation(editor, catalog);
const fee = (value) => ({
  type: "setParameter",
  scope: "scene",
  sceneId: "quay",
  id: "fee",
  value,
});

test("a successful Save As switches only after publishing and clears old history", async () => {
  const content = {
    game: fixture("game.example.json"),
    name: "原作",
    assets: [],
  };
  let fail = true;
  const repository = {
    reserve: async () => ({ workspace: { id: "new" } }),
    publish: async (ticket) => {
      if (fail) throw Error("拒绝写入");
      return { ...ticket, base: {} };
    },
  };
  const edit = createEditSession(editor, {
    content,
    opened: {
      workspace: { id: "original" },
      base: {},
      content,
      diagnostics: [],
    },
    repository,
  });
  edit.focus({ kind: "param", id: "fee", sceneId: "quay" });
  edit.submit(edit.read().stamp, fee(5));
  const old = edit.read();
  const as = { parent: "/projects", folder: "copy", name: "副本" };
  await assert.rejects(edit.save(as), /拒绝写入/);
  assert.deepEqual(edit.read().stamp, old.stamp);
  assert.equal(edit.read().past, 1);
  assert.equal(edit.read().binding.workspace.id, "original");
  fail = false;
  const request = edit.save(as);
  edit.undo();
  assert.equal(edit.submit(old.stamp, fee(4)).status, "stale");
  await request;
  const next = edit.read();
  assert.equal(next.binding.workspace.id, "new");
  assert.notEqual(next.stamp.sessionId, old.stamp.sessionId);
  assert.equal(next.past + next.future, 0);
  assert.equal(next.dirty, false);
  assert.deepEqual(next.target, old.target);
  assert.equal(next.current.name, "副本");
  assert.equal(next.current.game, old.current.game);
  assert.equal(edit.submit(old.stamp, fee(4)).status, "stale");
});

test("a custom name cannot bypass missing template dependencies", async () => {
  const bare = createCreation(createEditor({ modules: [core] }), catalog);
  await assert.rejects(
    bare.create({ name: "新游戏", templateId: "board" }),
    (e) => e.code === "MODULE_MISSING",
  );
});

test("the player keeps its original image after an edit, aborted and released leases are independent", async () => {
  const content = await creation.create({ templateId: "board" });
  const edit = createEditSession(editor, { content }),
    editing = createEditHost(editor, edit);
  const run = createRunSession(editor, content);
  const player = createPlayHost(run, editing.read().assets);
  const id = "riverbank";
  const a = new AbortController(),
    b = new AbortController();
  const first = await player.read().assets.acquire(id, a.signal);
  const shared = await player.read().assets.acquire(id, b.signal);
  assert.equal(first.url, shared.url);
  edit.replaceAsset(
    edit.read().stamp,
    id,
    new Blob(["replacement"], { type: "image/webp" }),
  );
  const replacement = await editing.read().assets.acquire(id, b.signal);
  assert.notEqual(first.url, replacement.url);
  a.abort();
  first.release();
  assert.equal(
    (await (await fetch(shared.url)).blob()).size,
    content.assets.find((a) => a.id === id).blob.size,
  );
  assert.equal(await (await fetch(replacement.url)).text(), "replacement");
  await assert.rejects(editing.read().assets.acquire(id, a.signal), {
    name: "AbortError",
  });
  shared.release();
  shared.release();
  await assert.rejects(fetch(first.url));
  b.abort();
  await assert.rejects(fetch(replacement.url));
  edit.undo();
  assert.equal(edit.read().current.assets, content.assets);
});

test("trials isolate the 84 and 88 routes from both play state and edit history", async () => {
  const content = await creation.create({
    templateId: "board",
    inputs: { turns: 6, goal: 85 },
  });
  const edit = createEditSession(editor, { content }),
    main = createRunSession(editor, content, 64);
  for (const [route, expected] of [
    ["1222212", 84],
    ["112122", 88],
  ]) {
    const trial = createTrialHost(
      editor,
      createRunSession(editor, content, 64),
      createEditHost(editor, edit).read().assets,
    );
    for (const step of route) {
      if (trial.read().projection.result) break;
      const handle = trial
        .read()
        .commands.find(
          (c) => c.input.ruleId === (step === "1" ? "walk" : "hurry"),
        ).input;
      assert.equal(trial.send(handle).status, "played");
    }
    const stats = trial.summarize();
    assert.equal(
      stats.metrics.find((m) => m.label.endsWith(" · 资金")).values.at(-1),
      expected,
    );
    assert.equal(stats.labels.length, 7);
  }
  assert.equal(main.read().steps, 0);
  assert.equal(edit.read().past, 0);
});

test("ledger matches fields by source and identity when effects are inserted or re-ordered", () => {
  const doc = fixture("game.example.json");
  const charge = {
    kind: "attribute",
    key: "funds",
    sceneId: "quay",
    subject: "merchant-01",
    source: "walk",
    before: 60,
    after: 57,
  };
  const pickup = { ...charge, source: "pickup", before: 57, after: 45 };
  const extra = { ...charge, source: "bonus", before: 45, after: 55 };
  const rows = ledger(
    doc,
    [{ changes: [extra, pickup, { ...charge, after: 53 }] }],
    [{ changes: [charge, pickup] }],
  );
  assert.equal(rows[0].before, undefined);
  assert.equal(rows[1].different, false);
  assert.equal(rows[2].before, charge);
  assert.equal(rows[2].different, true);
});
