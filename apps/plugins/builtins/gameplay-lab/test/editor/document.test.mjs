import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture, engine } from "../helpers.mjs";
const { createEditor, core } = engine();
const editor = createEditor({ modules: [core] });
test("core alone reads and writes the portable blank game without retaining input", () => {
  const original = fixture("blank-project/project.json").game;
  const blank = editor.createBlank();
  assert.deepEqual(blank, original);
  const read = editor.parse(original);
  assert.equal(read.ok, true, JSON.stringify(read.diagnostics));
  assert.equal(read.readOnly, false);
  assert.deepEqual(editor.serialize(read.game), blank);
  original.title = "modified";
  assert.equal(read.game.title, "我的游戏");
  assert.throws(() => {
    read.game.title = "other";
  });
  assert.equal(editor.validate(blank).playable, true);
});
test("bad roots, malformed documents, duplicate IDs and missing entries are located", () => {
  for (const change of [
    (g) => (g.scenes[0].root.type = "core.item"),
    (g) => g.scenes.push(g.scenes[0]),
    (g) => (g.entrySceneId = "x"),
    (g) => (g.version = 2),
    (g) => g.scenes[0].rules.push({}),
  ]) {
    const doc = editor.createBlank();
    change(doc);
    const result = editor.parse(doc);
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics[0].path.length, result.diagnostics[0].message);
  }
});
test("missing modules and damaged optional hints are preserved read-only", () => {
  const doc = fixture("game.example.json");
  const snapshot = structuredClone(doc);
  assert.equal(editor.parse(doc).readOnly, true);
  assert.deepEqual(doc, snapshot);
  const blank = editor.createBlank();
  blank.authoring = { fields: [{}] };
  const result = editor.parse(blank);
  assert.equal(result.readOnly, true);
  assert.equal(result.ok, true);
  assert.ok(blank.authoring);
});
test("module registration fails closed and catalogs are isolated", () => {
  const extra = {
    id: "addon",
    major: 1,
    requires: { core: 1 },
    definitions: [],
  };
  for (const list of [
    [core, core],
    [extra],
    [core, { ...extra, requires: { addon: 1 } }],
    [core, { ...extra, requires: { core: 2 } }],
    [
      core,
      {
        ...extra,
        definitions: [{ kind: "action", type: "addon.bad", label: "bad" }],
      },
    ],
  ])
    assert.throws(() => createEditor({ modules: list }));
  assert.deepEqual(
    createEditor({ modules: [extra, core] }).describe(),
    createEditor({ modules: [core, extra] }).describe(),
  );
  assert.throws(() => editor.describe().definitions.push({}));
});
