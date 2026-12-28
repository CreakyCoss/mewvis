import { test } from "node:test";
import assert from "node:assert/strict";
import { fixture, full } from "../helpers.mjs";
const { editor } = full();
for (const file of [
  "registration",
  "game",
  "objects",
  "sorting",
  "timing",
  "patrol",
  "courier",
  "selection",
]) {
  test("compile prerequisites · " + file, () => {
    const data = fixture(file + ".example.json");
    const parsed = editor.parse(data);
    assert.ok(parsed.ok, JSON.stringify(parsed.diagnostics));
    assert.deepEqual(parsed.diagnostics, []);
    assert.deepEqual(editor.serialize(parsed.game), data);
  });
}
for (const { name, base, command, expect } of fixture("editing.cases.json")
  .cases) {
  test(name, () => {
    const doc = fixture(base),
      before = structuredClone(doc);
    const res = editor.apply(doc, command);
    assert.deepEqual(doc, before);
    assert.equal(res.status, expect.status, JSON.stringify(res.diagnostics));
    if (expect.code)
      assert.ok(
        res.diagnostics.some((d) => d.code === expect.code),
        JSON.stringify(res.diagnostics),
      );
    if (expect.ownerRules) {
      assert.deepEqual(
        res.impact.filter((r) => r.kind === "owner").map((r) => r.source.id),
        expect.ownerRules,
      );
      assert.equal(
        res.impact.filter((r) => r.kind === "layout").length,
        expect.positionCount,
      );
    }
    if (expect.spawnUses) {
      assert.equal(
        res.impact.filter((r) => r.path.includes("then")).length,
        expect.spawnUses,
      );
      assert.equal(
        res.impact.filter((r) => r.kind === "owner").length,
        expect.sceneOwnerUses,
      );
    }
    if (res.status !== "ready") {
      assert.equal(res.next, undefined);
      return;
    }
    const next = res.next,
      find = (id) => next.scenes.find((s) => s.id === id);
    if (expect.playable !== undefined)
      assert.equal(res.playable, expect.playable);
    if (expect.entrySceneId)
      assert.equal(next.entrySceneId, expect.entrySceneId);
    if (expect.sceneCount) assert.equal(next.scenes.length, expect.sceneCount);
    if (expect.fees) {
      assert.equal(res.changes.length, expect.changedDefinitions);
      assert.equal(
        res.impact.filter((r) => r.kind === "use").length,
        expect.gameUses,
      );
      assert.equal(
        res.impact.filter((r) => r.kind === "authoring").length,
        expect.authoringUses,
      );
      assert.deepEqual(
        next.scenes.map((s) => s.parameters.find((p) => p.id === "fee").value),
        expect.fees,
      );
    }
    if (expect.winOwner)
      assert.equal(
        find("ferry").rules.find((r) => r.id === "win").ownerId,
        expect.winOwner,
      );
    if (expect.newNodes) {
      const s = find("ferry"),
        old = before.scenes.find((x) => x.id === "ferry");
      assert.equal(s.rules.length - old.rules.length, expect.newRules);
      assert.equal(
        s.authoring.positions.length - old.authoring.positions.length,
        expect.newPositions,
      );
      assert.equal(s.authoring.fields.length, old.authoring.fields.length);
      const [first, copy] = s.root.children;
      assert.notEqual(first.id, copy.id);
      assert.equal(copy.props.entry.id, copy.children[0].id);
      assert.equal(
        copy.children[0].children[0].props.target.id,
        copy.children[1].id,
      );
    }
    if (expect.copyFee) {
      for (const [id, value] of [
        ["quay", 7],
        ["quay-copy", 3],
      ])
        assert.equal(find(id).parameters[0].value, value);
    }
    if (expect.lifeMax) assert.equal(next.attributes[0].max, expect.lifeMax);
  });
}
