import test from "node:test";
import {
  readFile,
  writeFile,
  unlink,
  utimes,
  cp,
  mkdir,
  copyFile,
  symlink,
  access,
} from "node:fs/promises";
import { join } from "node:path";
import assert from "node:assert/strict";
import { full, fixture, bundle } from "../helpers.mjs";
import { createProjectHost } from "../host-fixture.mjs";
const { editor, createRepository, newAsset, checkManifest, decode, encode } =
  full(`
export * from "./app/projects/repository"
export * from "./app/projects/assets"
export * from "./app/projects/codec"`);
const repo = (h, files = h.files, storage = h.data.storage) =>
  createRepository(editor, h.data.workspaces, files, storage);
const specs = fixture("app.cases.json");
const sample = fixture(specs.composed);
const asset = sample.assets[0],
  image = await readFile(
    new URL("../fixtures/template-project/" + asset.path, import.meta.url),
  );
const src = {
  ...sample,
  assets: [{ ...asset, blob: new Blob([image], { type: asset.type }) }],
};
const exists = async (path) =>
  access(path).then(
    () => true,
    () => false,
  );
const workspaceFile = (w) => join(w.path, "project.json");
const code = async (fn) => {
  try {
    await fn();
  } catch (e) {
    return e.code;
  }
  throw Error("expected failure");
};
test("project storage loads no UI, editor implementation, template factory or SDK", () => {
  const out = Object.values(
    bundle('export * from "./app/projects/repository"').metafile.outputs,
  )[0];
  assert.deepEqual(out.imports, []);
  for (const [file, { bytesInOutput }] of Object.entries(out.inputs))
    if (bytesInOutput)
      assert.doesNotMatch(file, /templates|renderer|editor\/kernel|\.tsx$/);
});
test("codec rejects invalid names, versions, IDs and paths", () => {
  for (const bad of [
    "https://remote/path",
    "assets/../x",
    "/abs",
    "assets/x/y",
    "assets/%2e%2e",
    "assets/UPPER",
    "assets/x\\f",
    "file://tmp/file",
  ]) {
    assert.throws(() => checkManifest([{ ...asset, path: bad }]));
  }
  assert.throws(() => checkManifest([asset, asset]));
  assert.throws(() =>
    checkManifest([asset, { ...asset, id: "another", type: "image/png" }]),
  );
  for (const a of [
    { ...sample, name: " " },
    { ...sample, formatVersion: 2 },
    { ...sample, old: true },
    { ...sample, game: null },
  ])
    assert.throws(() => decode(editor, JSON.stringify(a)));
  assert.deepEqual(JSON.parse(encode(editor, src)), sample);
});
test("project discovery ignores unrelated files and reports pending and missing main files", async () => {
  const h = await createProjectHost();
  try {
    const repository = repo(h);
    const dir = join(h.projectsPath, "其他目录");
    await mkdir(dir);
    const other = join(dir, "notes.json");
    const bytes = encode(editor, src);
    await writeFile(other, bytes);
    const unrelated = await repository.registerExisting(dir);
    await assert.rejects(repository.open(unrelated.id), { code: "NO_PROJECT" });
    assert.deepEqual(await repository.list(), []);
    assert.equal(await readFile(other, "utf8"), bytes);
    assert.equal(await exists(workspaceFile(unrelated)), false);
    const pending = await repository.reserve(h.projectsPath, "新项目");
    const issues = async () =>
      (await repository.list()).map((row) => [row.workspace.id, row.issue]);
    assert.deepEqual(await issues(), [
      [pending.workspace.id, "尚未完成首次保存"],
    ]);
    await repository.publish(pending, fixture(specs.blank));
    assert.deepEqual(await issues(), [[pending.workspace.id, undefined]]);
    await unlink(workspaceFile(pending.workspace));
    assert.deepEqual(await issues(), [[pending.workspace.id, "项目文件缺失"]]);
    await assert.rejects(repository.open(pending.workspace.id), {
      code: "NO_PROJECT",
    });
  } finally {
    await h.close();
  }
});

test("project repository exercises the host's isolated workspaces and file commits", async () => {
  let h = await createProjectHost(),
    r = repo(h);
  const verified = new Set();
  const verify = (id, value) => {
    assert.deepEqual(value, specs.host.find((x) => x.id === id).expect, id);
    verified.add(id);
  };
  try {
    const a = await r.reserve(h.projectsPath, "空白练习"),
      w = a.workspace;
    verify("host-layout", {
      marker: await exists(join(w.path, ".mewvis/workspace.json")),
      database: await exists(join(w.path, "workspace.db")),
      published: await exists(workspaceFile(w)),
    });
    const blank = fixture(specs.blank);
    const first = await r.publish(a, blank);
    const reopened = await r.open(w.id);
    verify("blank", {
      name: reopened.content.name,
      assetCount: reopened.content.assets.length,
      folder: await exists(join(w.path, "assets")),
    });
    verify("exclusive", {
      status: await code(() => r.reserve(h.projectsPath, "空白练习")),
      unchanged: first.base.raw === (await r.open(w.id)).base.raw,
    });
    let fail = true;
    const unreliable = repo(h, {
      ...h.files,
      async writeText(...args) {
        if (fail) throw new Error("offline");
        return h.files.writeText(...args);
      },
    });
    const b = await unreliable.reserve(h.projectsPath, "多关卡"),
      ws = b.workspace;
    await assert.rejects(unreliable.publish(b, src), /offline/);
    const before = await exists(workspaceFile(ws));
    fail = false;
    const saved = await unreliable.publish(b, src);
    verify("assets-first", {
      before,
      after: await exists(workspaceFile(ws)),
      files: (await h.files.list(join(ws.path, "assets"))).length,
    });
    const root = h.root;
    await h.close(false);
    h = await createProjectHost(root);
    r = repo(h);
    const opened = await r.open(ws.id),
      data = opened.content;
    const matches = async (x) =>
      Buffer.from(await x.assets[0].blob.arrayBuffer()).equals(image);
    verify("restart", {
      scenes: data.game.scenes.length,
      assets: data.assets.length,
      sameGame: JSON.stringify(data.game) === JSON.stringify(sample.game),
      sameBytes: await matches(data),
    });
    const clash = await r.reserve(h.projectsPath, "冲突");
    const clashPath = join(clash.workspace.path, asset.path);
    await h.files.mkdir(join(clash.workspace.path, "assets"));
    await h.files.writeText(clashPath, "original");
    verify("asset-clash", {
      status: await code(() => r.publish(clash, src)),
      unchanged: (await h.files.readText(clashPath)) === "original",
    });
    const change = editor.apply(data.game, {
      type: "setParameter",
      scope: "scene",
      sceneId: "near",
      id: "cost",
      value: 3,
    });
    const copy = await r.publish(await r.reserve(h.projectsPath, "副本"), {
      ...data,
      game: change.next,
    });
    const fee = (c) =>
      c.game.scenes
        .find((s) => s.id === "near")
        .parameters.find((p) => p.id === "cost").value;
    verify("save-as", {
      sourceFee: fee((await r.open(ws.id)).content),
      copyFee: fee((await r.open(copy.workspace.id)).content),
      ownResource: await matches((await r.open(copy.workspace.id)).content),
      differentWorkspace: ws.id !== copy.workspace.id,
    });
    const replacement = newAsset(
      asset.id,
      new Blob([new Uint8Array([10, 11, 12])], { type: "image/webp" }),
    );
    const edited = { ...data, assets: [replacement] };
    const failing = repo(h, {
      ...h.files,
      writeText: async () => {
        throw new Error("unavailable");
      },
    });
    await assert.rejects(failing.save(ws, saved.base, edited));
    verify("asset-failure", {
      oldManifest: (await r.open(ws.id)).base.raw === saved.base.raw,
      oldAsset: await matches((await r.open(ws.id)).content),
      stagedUnused: await exists(join(ws.path, replacement.path)),
    });
    const next = await r.save(ws, saved.base, edited);
    const switched =
      (await r.open(ws.id)).content.assets[0].path === replacement.path;
    const restored = await r.save(ws, next.base, data);
    verify("asset-replace", {
      switched,
      reverted: await matches((await r.open(ws.id)).content),
      originalIntact: image.equals(await readFile(join(ws.path, asset.path))),
    });
    const external = await r.save(w, first.base, {
      ...blank,
      name: "外部编辑",
    });
    verify("stale-disk", {
      status: await code(() => r.save(w, first.base, blank)),
      savedName: (await r.open(w.id)).content.name,
    });
    const file = workspaceFile(w);
    await utimes(file, 1700000000, 1700000000);
    const old = await r.open(w.id);
    await writeFile(file, old.base.raw.replace("外部编辑", "外部改动"));
    await utimes(file, 1700000000, 1700000000);
    const st = await h.files.stat(file);
    verify("same-stat", {
      sameStat:
        old.base.modifiedAt === st.modifiedAt && old.base.size === st.size,
      contentConflict:
        (await code(() => r.save(w, old.base, blank))) === "FILE_CHANGED",
    });
    let timesWritten = 0;
    const lost = repo(h, {
      ...h.files,
      async writeText(...args) {
        timesWritten++;
        await h.files.writeText(...args);
        throw new Error("lost");
      },
    });
    const ack = await lost.save(w, (await r.open(w.id)).base, blank);
    verify("lost-ack", {
      outcome: ack.verified ? "verified" : "unverified",
      timesWritten,
    });
    const move = join(h.projectsPath, "纯内容");
    await mkdir(join(move, "assets"), { recursive: true });
    await copyFile(workspaceFile(ws), join(move, "project.json"));
    await copyFile(join(ws.path, asset.path), join(move, asset.path));
    const m = await r.registerExisting(move);
    const transferred = await r.open(m.id);
    verify("move-content", {
      newIdentity: m.id !== ws.id,
      sameProject: transferred.base.raw === restored.base.raw,
      sameBytes: await matches(transferred.content),
    });
    const clone = join(h.projectsPath, "克隆");
    await cp(ws.path, clone, { recursive: true });
    verify("clone-marker", {
      status: await code(() => r.registerExisting(clone)),
    });
    await r.detach(m.id);
    verify("detach", {
      registered: (await h.data.workspaces.list()).some((x) => x.id === m.id),
      projectStillOnDisk: await exists(workspaceFile(m)),
      assetStillOnDisk: await exists(join(move, asset.path)),
    });
    const noIndex = repo(h, h.files, {
      ...h.data.storage,
      setItem: async () => {
        throw Error("full");
      },
    });
    assert.ok(
      (await noIndex.save(w, ack.base, { ...blank, name: "已保存" })).notice,
    );
    assert.equal((await r.open(w.id)).content.name, "已保存");
    assert.equal(verified.size, 15);
  } finally {
    await h.close();
  }
});

test("distinct asset paths sharing one Blob are checked independently on save", async () => {
  const h = await createProjectHost();
  try {
    const r = repo(h);
    const ticket = await r.reserve(h.projectsPath, "同图多路径");
    const copy = newAsset("other", src.assets[0].blob);
    const stored = await r.publish(ticket, {
      ...src,
      assets: [...src.assets, copy],
    });
    const file = join(ticket.workspace.path, copy.path);
    const external = Buffer.from(image);
    external[external.length - 1] ^= 1;
    await writeFile(file, external);
    await assert.rejects(r.save(ticket.workspace, stored.base, src), {
      code: "FILE_CHANGED",
    });
    assert.equal(
      await readFile(workspaceFile(ticket.workspace), "utf8"),
      stored.base.raw,
    );
    assert.deepEqual(await readFile(file), external);
  } finally {
    await h.close();
  }
});
