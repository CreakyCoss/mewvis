import test from "node:test";
import assert from "node:assert/strict";
import { full, fixture } from "../helpers.mjs";

const {
  editor,
  createViewRegistry,
  playerRegions,
  readField,
  createEditHost,
  createEditSession,
  createRunSession,
  createPlayHost,
  replay,
  byId,
} = full(`
export * from "./renderer/registry"
export * from "./renderer/views/shared/fields"
export * from "./app/workbench/edit-host"
export * from "./app/workbench/edit-session"
export * from "./app/play/play-host"
export * from "./app/play/run-session"
export * from "./app/play/replay"`);
const { cases, views } = fixture("renderer.cases.json");
const input = (host, id) =>
  host.read().commands.find((c) => c.input.ruleId === id).input;
const fees = (host) =>
  host.read().game.scenes.map((s) => byId(s.parameters, "fee").value);
function walk(session, assets, ids, removeAt, onlyText = false) {
  const result = { views: [] };
  let stale;
  const host = () => createPlayHost(session, assets);
  for (const [i, id] of ids.entries()) {
    // Replacing a mounted player obtains a new adapter for the existing session.
    const mounted = host();
    const registry = createViewRegistry(
      views.filter((v) => v.id !== "map" || i < removeAt),
    );
    const regions = playerRegions(registry, mounted.read().projection.entities);
    result.views.push(onlyText ? "text" : (regions[0]?.view ?? "text"));
    const command = input(mounted, id);
    assert.equal(mounted.send(command).status, "played");
    if (i === 1) stale = command;
    for (const x of mounted.read().projection.entities) {
      for (const [k, v] of Object.entries(x.attrs))
        if (["funds", "supplies", "tide"].includes(k)) result[k] = v;
    }
  }
  result.outcome = session.read().projection.result?.outcome;
  return { result, stale };
}
function actual(c) {
  let game = fixture(c.file);
  if (c.kind === "bare") {
    delete game.authoring;
    game.scenes.forEach((s) => delete s.authoring);
  }
  const scene = byId(game.scenes, c.sceneId ?? game.entrySceneId);
  if (c.kind === "badField")
    byId(scene.authoring.fields, c.fieldId).target.id = c.missing;
  if (c.kind === "rename") {
    const { nodeId } = byId(scene.authoring.fields, c.fieldId).target;
    game = JSON.parse(JSON.stringify(game), (key, val) =>
      ["id", "ownerId", "nodeId"].includes(key) && val === nodeId
        ? c.newId
        : val,
    );
  }
  if (c.edit && c.kind === "blocked") game = editor.apply(game, c.edit).next;
  const content = { name: game.title, assets: [], game };
  const edit = createEditSession(editor, { content });
  const host = createEditHost(editor, edit);
  const snap = host.read(),
    current = byId(game.scenes, snap.sceneId);
  const fields = (current.authoring?.fields ?? []).map((f) =>
    readField(game, current, f),
  );
  const field = byId(fields, c.fieldId);
  const config = [
    ...views.filter((v) => !c.without?.includes(v.id)),
    ...(c.add ? [c.add] : []),
  ];
  const registry = createViewRegistry(config);
  const launch = () => createRunSession(editor, content, 47);
  const outcome = () =>
    walk(
      launch(),
      snap.assets,
      ["walk", "depart", "build", "depart", "climb"],
      Infinity,
    ).result.outcome;
  const balance = (s) =>
    s.read().projection.entities.find((e) => "funds" in e.attrs).attrs.funds;
  switch (c.kind) {
    case "match": {
      const d = snap.inspect({
        kind: "node",
        id: c.nodeId,
        sceneId: c.sceneId,
      }).definition;
      const match = {
        slot: c.slot,
        type: d.type,
        capabilities: d.provides,
        preferred: c.choose,
      };
      assert.equal(
        registry.resolve(match),
        createViewRegistry(config.reverse()).resolve(match),
      );
      return registry.resolve(match);
    }
    case "regions":
      return playerRegions(registry, launch().read().projection.entities).map(
        (r) => r.view,
      );
    case "fields":
      return game.scenes.map((s) => {
        const f = readField(game, s, byId(s.authoring.fields, c.fieldId));
        return [f.target.sceneId, f.target.id, f.value];
      });
    case "edit": {
      const command = field.command(c.value);
      assert.equal(host.submit(snap.stamp, command).status, "accepted");
      const uses = host
        .read()
        .inspect(field.target)
        .references.uses.filter((r) => r.kind === "use").length;
      const changed = {
        command,
        uses,
        fees: fees(host),
        history: edit.read().past,
      };
      edit.undo();
      return { ...changed, afterUndo: fees(host) };
    }
    case "bare":
      return {
        basicFields: fields.length,
        scenes: game.scenes.length,
        rules: game.scenes.flatMap((s) => s.rules).length,
        outcome: outcome(),
      };
    case "badField":
      return {
        invalid: fields.filter((f) => !f.command).map((f) => f.id),
        valid: fields.filter((f) => f.command).map((f) => f.id),
        outcome: outcome(),
      };
    case "rename":
      return { id: field.target.id, value: field.value, outcome: outcome() };
    case "replay": {
      const old = launch();
      old.send(input(old, c.input));
      const before = balance(old);
      host.submit(snap.stamp, c.edit);
      const next = replay(editor, edit.read().current, old).session;
      return { before, oldRun: balance(old), newRun: balance(next) };
    }
    case "staleEdit": {
      const change = field.command(c.value),
        preview = host.preview(snap.stamp, change);
      assert.equal(preview.status, "review");
      host.submit(snap.stamp, change);
      edit.undo();
      return {
        status: host.accept(preview.ticket).status.toUpperCase(),
        fee: fees(host)[0],
        history: edit.read().past,
      };
    }
    case "swap":
    case "play": {
      const s = launch();
      const { result } = walk(s, snap.assets, c.inputs, c.after ?? Infinity);
      const text = walk(launch(), snap.assets, c.inputs, 0, true).result;
      assert.deepEqual({ ...text, views: result.views }, result);
      assert.equal(s.read().steps, c.inputs.length);
      return result;
    }
    case "staleInput": {
      const s = launch(),
        { result, stale } = walk(s, snap.assets, c.inputs, Infinity);
      return {
        status: s.send(stale).status.toUpperCase(),
        scene: s.current().sceneId,
        spent: 5 - result.supplies,
      };
    }
    case "blocked": {
      const s = launch(),
        p = createPlayHost(s, snap.assets),
        command = input(p, c.input);
      const status = p.send(command).status;
      assert.equal(createPlayHost(s, snap.assets).send(command).status, status);
      return { status, balance: balance(s), scene: s.current().sceneId };
    }
    default:
      assert.fail(c.kind);
  }
}
for (const c of cases)
  test(c.name, () => assert.deepEqual(actual(c), c.expect));
test("player host rejects hidden assets, future passages and arbitrary target queries", async () => {
  const game = fixture("game.example.json");
  game.entrySceneId = "ferry";
  const session = createRunSession(editor, { game, name: "渡口", assets: [] });
  const host = createPlayHost(session, {
    acquire() {
      throw Error("不可到达");
    },
  });
  const snap = host.read();
  assert.equal(
    snap.projection.entities.filter((e) => e.type === "graph.passage").length,
    1,
  );
  assert.equal("game" in snap, false);
  assert.equal("submit" in host, false);
  assert.throws(() => snap.options(input(host, "climb")));
  await assert.rejects(
    snap.assets.acquire("future", new AbortController().signal),
    /不可见/,
  );
});
