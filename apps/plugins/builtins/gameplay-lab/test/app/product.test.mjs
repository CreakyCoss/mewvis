import test from "node:test";
import assert from "node:assert/strict";
import { full } from "../helpers.mjs";
import { createProjectHost } from "../host-fixture.mjs";

const {
  editor,
  board,
  towerDefense,
  story,
  createTemplateCatalog,
  createCreation,
  createEditSession,
  createRunSession,
  createRepository,
  newAsset,
  encode,
  decode,
  retest,
  ruleAt,
  testFeedback,
  disposeTest,
  samePlaySource,
  projectArt,
  opening,
  createEditHost,
} = full(`
export * from "./templates"
export * from "./app/projects/creation"
export * from "./app/projects/openings"
export * from "./app/projects/assets"
export * from "./app/projects/artwork"
export * from "./app/projects/repository"
export * from "./app/projects/codec"
export * from "./app/workbench/edit-session"
export * from "./app/workbench/edit-host"
export * from "./app/play/run-session"
export * from "./app/play/retest"
`);
const catalog = createTemplateCatalog([board, towerDefense, story]);
const creation = createCreation(editor, catalog);
const create = (templateId, inputs) => creation.create({ templateId, inputs });
const act = (run, id) => {
  const cmd = run.read().commands.find((c) => c.input.ruleId === id);
  assert.ok(cmd && !cmd.disabled, cmd?.disabled ?? id);
  assert.equal(run.send(cmd.input).status, "played");
};
function change(session, id, value) {
  const { stamp, sceneId } = session.read();
  assert.equal(
    session.submit(stamp, {
      type: "setParameter",
      scope: "scene",
      sceneId,
      id,
      value,
    }).status,
    "accepted",
  );
}

test("nine template openings are distinct, validated and detached from project storage", async () => {
  for (const manifest of catalog.list("game")) {
    const { id, openings } = manifest;
    assert.equal(openings.length, 3);
    assert.equal(
      new Set(openings.map((_, index) => opening(manifest, { index }).key))
        .size,
      3,
    );
    const standard = await create(id);
    for (const [index, version] of openings.entries()) {
      const { inputs, label } = opening(manifest, { index });
      assert.equal(label, version.title);
      const content = await create(id, inputs);
      if (!index) assert.deepEqual(content.game, standard.game);
      else assert.notDeepEqual(content.game, standard.game);
      assert.ok(catalog.openingAdvice(id, inputs)?.message);
      const project = encode(editor, content);
      assert.doesNotMatch(
        project,
        /templateId|openings|coverSprites|tagline|data:image/,
      );
      const { game } = decode(editor, project);
      const run = createRunSession(editor, { ...content, game }, 5);
      assert.ok(run.read().commands.some((c) => !c.disabled));
    }
  }
  assert.throws(() => catalog.openingAdvice(board.manifest.id, { funds: 0 }), {
    code: "BAD_INPUT:funds",
  });
  assert.equal(
    catalog.openingAdvice(towerDefense.manifest.id, { starting: 0 }).caution,
    true,
  );
  const bad = (openings) => () =>
    createTemplateCatalog([
      { ...board, manifest: { ...board.manifest, openings } },
    ]);
  const [a, b] = board.manifest.openings;
  assert.throws(bad([a, a]), { code: "DUPLICATE_FIELD" });
  assert.throws(bad([b]), { code: "BAD_OPENING" });
  assert.throws(bad([a, { ...b, inputs: { turns: 0 } }]), {
    code: "BAD_INPUT:turns",
  });
});

test("every advertised opening has a winning route without lucky rolls or edits", async () => {
  for (const { id, openings } of catalog.list("game")) {
    for (const version of openings) {
      const game = await create(id, version.inputs);
      const run = createRunSession(editor, game, 42);
      if (id === board.manifest.id) {
        for (const step of ["walk", "walk", "hurry", "walk", "hurry", "hurry"])
          act(run, step);
      } else if (id === story.manifest.id) {
        for (const step of [
          "search-store",
          "take-ledger",
          "ledger-return",
          "board-boat",
          "show-ledger",
        ])
          act(run, step);
      } else {
        // The second wave can cost one point of integrity when supplies are scarce.
        const towers =
          version.id === "shortage"
            ? ["north", null, "center"]
            : ["north", "south", "center"];
        for (const position of towers) {
          if (position) act(run, "build-" + position + "-tower");
          act(run, "start-wave");
          for (
            let step = 0;
            step < 8 &&
            run
              .read()
              .commands.some(
                (c) => c.input.ruleId === "advance-wave" && !c.disabled,
              );
            step++
          )
            act(run, "advance-wave");
        }
      }
      assert.equal(run.current().result?.outcome, "success", version.title);
    }
  }
});

test("opening probes are isolated, reusable and updated only for the current game", async () => {
  const content = await create(board.manifest.id);
  const edit = createEditSession(editor, { content });
  const host = createEditHost(editor, edit);
  const first = host.read().opening();
  const walk = (probe) => probe.commands.find((c) => c.input.ruleId === "walk");
  const roll = first.commands.find((c) => c.input.ruleId === "roll");
  const example = first.inspect(roll);
  assert.equal(example.sampled, true);
  assert.equal(first.inspect(roll), example);
  assert.ok(first.inspect(walk(first)).changes.includes("资金 60 → 45"));
  assert.equal(edit.read().dirty, false);
  host.focus({ kind: "node", sceneId: content.game.entrySceneId, id: "pawn" });
  assert.equal(host.read().opening(), first);
  change(edit, "fee", 6);
  const changed = host.read().opening();
  assert.ok(changed.inspect(walk(changed)).changes.includes("资金 60 → 42"));
  assert.equal(changed.inspect(walk(first)), undefined);
  change(edit, "fee", 61);
  const blocked = host.read().opening();
  assert.ok(walk(blocked).disabled);
  assert.equal(blocked.inspect(walk(blocked)), undefined);
});

test("live tuning preserves a blocked suffix until undo, then adopts new actions or a rewind", async () => {
  const source = await create(towerDefense.manifest.id);
  assert.deepEqual(projectArt(source.game).sprites.frames, [0, 3, 1, 2, 0]);
  const session = createRunSession(editor, source, 991);
  const edit = createEditSession(editor, { content: source });
  act(session, "build-center-tower");
  act(session, "start-wave");
  const initial = { session };
  change(edit, "center-tower-cost", 5);
  const changed = retest(editor, edit.read().current, initial);
  assert.match(testFeedback(changed), /已复测 2 步 · 补给 1 → 0/);
  assert.equal(changed.session.seed, 991);
  assert.equal(changed.original, session);
  change(edit, "center-tower-cost", 6);
  const blocked = retest(editor, edit.read().current, changed);
  assert.match(testFeedback(blocked), /第 1 步停止.*6 补给/);
  assert.equal(blocked.session.read().paused, true);
  assert.equal(blocked.session.read().steps, 0);
  assert.equal(ruleAt(blocked).id, "build-center-tower");
  assert.equal(session.read().steps, 2);
  edit.undo();
  const recovered = retest(editor, edit.read().current, blocked);
  assert.equal(recovered.session.read().paused, false);
  assert.equal(recovered.session.read().steps, 2);
  act(recovered.session, "advance-wave");
  assert.equal(testFeedback(recovered), undefined);
  change(edit, "gate", 7);
  const continued = retest(editor, edit.read().current, recovered);
  assert.equal(continued.session.read().steps, 3);
  assert.equal(continued.original, recovered.session);
  continued.session.rewind();
  change(edit, "gate", 6);
  const rewound = retest(editor, edit.read().current, continued);
  assert.equal(rewound.session.read().steps, 2);
  assert.equal(rewound.session.seed, 991);
  assert.equal(ruleAt(rewound).id, "start-wave");
  disposeTest(rewound);
});

test("cover selection survives save and copy without loading unrelated files or touching recent order", async () => {
  const host = await createProjectHost();
  try {
    const repo = createRepository(
      editor,
      host.data.workspaces,
      host.files,
      host.data.storage,
    );
    const content = await create(board.manifest.id);
    const extra = newAsset("extra", new Blob(["other"], { type: "image/png" }));
    const cover = {
      source: "asset",
      assetId: extra.id,
      x: 33,
      y: 40,
      zoom: 175,
    };
    const withCover = { ...content, assets: [...content.assets, extra], cover };
    const ticket = await repo.reserve(host.projectsPath, "旅行");
    const { workspace } = await repo.publish(ticket, withCover);
    const before = await repo.list();
    const preview = await repo.poster(workspace.id);
    assert.deepEqual(
      preview.assets.map((a) => a.id),
      ["extra"],
    );
    assert.deepEqual(before, await repo.list());
    const opened = await repo.open(workspace.id);
    assert.equal(opened.content.assets.length, 3);
    assert.deepEqual(opened.content.cover, cover);
    const clone = await repo.reserve(host.projectsPath, "旅行副本");
    const copy = await repo.publish(clone, {
      ...opened.content,
      name: "旅行副本",
    });
    assert.deepEqual((await repo.open(copy.workspace.id)).content.cover, cover);
    const scene = { source: "scene", x: 75, y: 35, zoom: 120 };
    await repo.save(workspace, opened.base, {
      ...opened.content,
      cover: scene,
    });
    const shot = await repo.poster(workspace.id);
    assert.deepEqual(shot.cover, scene);
    assert.equal(shot.assets.length, 2);
    assert.equal(projectArt(shot.game, shot.cover).scene.paths.length, 1);
    assert.deepEqual((await repo.poster(copy.workspace.id)).cover, cover);
  } finally {
    await host.close();
  }
});

test("only project-owned images may be referenced by a cover, edits and undo are independent of gameplay", async () => {
  const source = await create(story.manifest.id);
  const image = newAsset(
    "picture",
    new Blob(["image"], { type: "image/webp" }),
  );
  const content = { ...source, assets: [...source.assets, image] };
  const cover = { source: "asset", assetId: image.id, x: 0, y: 100, zoom: 130 };
  const edit = createEditSession(editor, { content });
  const stamp = edit.read().stamp;
  assert.equal(edit.setCover(stamp, cover).status, "accepted");
  assert.equal(edit.setCover(stamp, cover).status, "stale");
  assert.ok(samePlaySource(content, edit.read().current));
  assert.ok(edit.read().dirty);
  assert.equal(
    edit.removeAsset(edit.read().stamp, image.id).status,
    "needsResolution",
  );
  assert.equal(
    edit.replaceAsset(
      edit.read().stamp,
      image.id,
      new Blob(["text"], { type: "text/plain" }),
    ).status,
    "rejected",
  );
  change(edit, "tide", 3);
  assert.deepEqual(edit.read().current.cover, cover);
  edit.undo();
  edit.undo();
  assert.equal(edit.read().dirty, false);
  edit.redo();
  assert.deepEqual(edit.read().current.cover, cover);
  assert.ok(projectArt(content.game, { ...cover, source: "scene" }).scene.text);
  const file = JSON.parse(encode(editor, content));
  for (const bad of [
    { zoom: 0 },
    { x: -1 },
    { y: 101 },
    { assetId: "outside" },
    { source: "scene" },
    { source: "remote" },
    { url: "../extra.png" },
  ]) {
    const data = { ...file, cover: { ...cover, ...bad } };
    assert.throws(() => decode(editor, JSON.stringify(data)), {
      code: "FORMAT",
    });
  }
});
