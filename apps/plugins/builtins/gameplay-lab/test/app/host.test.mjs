import { createRequire } from "node:module";
import {
  readFile,
  writeFile,
  access,
  utimes,
  mkdir,
  copyFile,
  cp,
} from "node:fs/promises";
import assert from "node:assert/strict";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { createProjectHost } from "../host-fixture.mjs";
// Only the SDK fixture's temporary workspace is written. Source samples are read-only.
const here = fileURLToPath(new URL("../fixtures/", import.meta.url));
const require = createRequire(
  new URL("../../../../../server/package.json", import.meta.url),
);
const Ajv = require("ajv/dist/2020.js");
const read = async (path) =>
  JSON.parse(await readFile(join(here, path), "utf8"));
test("游戏沙盘项目协议与宿主能力核对（独立临时目录）", async () => {
  const specs = await read("app.cases.json");
  const blank = await read(specs.blank),
    sample = await read(specs.composed);
  const validator = new Ajv({
    strict: true,
    allErrors: true,
    allowUnionTypes: true,
  })
    .addSchema(
      await read("../../main/editor/protocol/game.schema.json"),
      "main/editor/protocol/game.schema.json",
    )
    .addSchema(
      await read("../../main/app/projects/project.schema.json"),
      "main/app/projects/project.schema.json",
    )
    .getSchema("main/app/projects/project.schema.json");
  const encoded = (p) => {
    assert(validator(p), JSON.stringify(validator.errors?.slice(0, 3)));
    return JSON.stringify(p, null, 2) + "\n";
  };
  const art = sample.assets[0].path;
  const initial = await readFile(join(here, dirname(specs.composed), art));
  const results = new Map();
  const verify = (id, value) => {
    const tc = specs.host.find((t) => t.id === id);
    assert.deepEqual(value, tc.expect, tc.name);
    assert(!results.has(id));
    results.set(id, value);
    console.log("ok", id);
  };
  let h = await createProjectHost();
  const root = h.root;
  const ws = () => h.data.workspaces;
  const make = async (name) =>
    ws().create({ name, path: join(h.projectsPath, name), exclusive: true });
  const file = (w) => join(w.path, "project.json");
  const has = async (p) => {
    try {
      await access(p);
      return true;
    } catch (e) {
      if (e.code === "ENOENT") return false;
      throw e;
    }
  };
  const code = async (f) => {
    try {
      await f();
      throw Error("expected failure");
    } catch (e) {
      if (!e.code) throw e;
      return e.code;
    }
  };
  const readyFile = async (w, p) => h.files.writeText(file(w), encoded(p));
  const snap = async (w) => {
    const target = await ws().get(w.id);
    const a = await h.files.stat(file(target));
    const text = await h.files.readText(file(target));
    const b = await h.files.stat(file(target));
    assert.equal(a.modifiedAt, b.modifiedAt);
    assert.equal(a.size, b.size);
    const doc = JSON.parse(text);
    assert(validator(doc));
    return { doc, text, mtime: b.modifiedAt, size: b.size };
  };
  const update = async (w, prev, p) =>
    h.files.writeText(file(w), encoded(p), {
      overwrite: true,
      expectedModifiedAt: prev.mtime,
    });
  const matches = async (w, name, b) =>
    Buffer.from(await h.files.readBinary(join(w.path, name))).equals(b);
  const saveAsset = async (w, name, b) => {
    const path = join(w.path, name);
    try {
      await h.files.writeBinary(path, b);
    } catch (e) {
      if (e.code !== "FILE_EXISTS" || !(await matches(w, name, b))) throw e;
    }
  };
  try {
    const a = await make("练习一");
    verify("host-layout", {
      marker: await has(join(a.path, ".mewvis", "workspace.json")),
      database: await has(join(a.path, "workspace.db")),
      published: await has(file(a)),
    });
    await readyFile(a, blank);
    const first = await snap(a);
    verify("blank", {
      name: first.doc.name,
      assetCount: first.doc.assets.length,
      folder: await has(join(a.path, "assets")),
    });
    verify("exclusive", {
      status: await code(() => make("练习一")),
      unchanged: (await snap(a)).text === first.text,
    });
    const b = await make("组合项目");
    await h.files.mkdir(join(b.path, "assets"));
    await saveAsset(b, art, initial);
    const aborted = await h.files.beginWrite(file(b));
    await h.files.writeChunk(
      aborted,
      0,
      new TextEncoder().encode(encoded(sample).slice(0, 128)),
    );
    await h.files.abortWrite(aborted);
    const before = await has(file(b));
    await saveAsset(b, art, initial);
    await readyFile(b, sample);
    verify("assets-first", {
      before,
      after: await has(file(b)),
      files: (await h.files.list(join(b.path, "assets"))).length,
    });
    // Use the app's private data directory for a recovery snapshot.
    const local = join((await h.files.roots()).dataPath, "recovery-sample");
    await h.files.mkdir(local);
    await h.files.mkdir(join(local, "assets"));
    const localSnapshot = { ...sample, name: "尚未保存的项目名" };
    await h.files.copy(join(b.path, art), join(local, art));
    await h.files.writeText(
      join(local, "project.json"),
      encoded(localSnapshot),
    );
    await h.data.storage.setItem("recent/" + b.id, { name: sample.name });
    await h.close(false);
    h = await createProjectHost(root);
    const loaded = await snap(b);
    verify("restart", {
      scenes: loaded.doc.game.scenes.length,
      assets: loaded.doc.assets.length,
      sameGame: encoded(loaded.doc) === encoded(sample),
      sameBytes: await matches(b, art, initial),
    });
    verify("local-recovery", {
      indexed:
        (await h.data.storage.getItem("recent/" + b.id))?.name === sample.name,
      recovered:
        (await h.files.readText(join(local, "project.json"))) ===
        encoded(localSnapshot),
      asset: await matches({ path: local }, art, initial),
      originalUnchanged: loaded.text === encoded(sample),
    });
    const c = await make("组合副本");
    const draft = structuredClone(loaded.doc);
    const price = (p) =>
      p.game.scenes
        .find((s) => s.id === "near")
        .parameters.find((v) => v.id === "cost");
    price(draft).value = 3;
    draft.name = "组合副本";
    await h.files.mkdir(join(c.path, "assets"));
    await h.files.copy(join(b.path, art), join(c.path, art));
    await readyFile(c, draft);
    verify("save-as", {
      sourceFee: price((await snap(b)).doc).value,
      copyFee: price((await snap(c)).doc).value,
      ownResource: await matches(c, art, initial),
      differentWorkspace: b.id !== c.id,
    });

    const other = await readFile(join(here, "../../assets/valley-map.webp"));
    const newArt = "assets/v2.webp";
    assert(!other.equals(initial));
    verify("asset-clash", {
      status: await code(() => saveAsset(b, art, other)),
      unchanged: await matches(b, art, initial),
    });
    const next = structuredClone(sample);
    next.assets[0].path = newArt;
    await saveAsset(b, newArt, other);
    const change = await h.files.beginWrite(file(b), {
      overwrite: true,
      expectedModifiedAt: loaded.mtime,
    });
    await h.files.writeChunk(
      change,
      0,
      new TextEncoder().encode(encoded(next).slice(0, 128)),
    );
    await h.files.abortWrite(change);
    verify("asset-failure", {
      oldManifest: (await snap(b)).text === loaded.text,
      oldAsset: await matches(b, art, initial),
      stagedUnused: await matches(b, newArt, other),
    });
    await update(b, loaded, next);
    const changed = await snap(b);
    const switched =
      changed.doc.assets[0].path === newArt &&
      (await matches(b, newArt, other));
    await update(b, changed, sample);
    const back = await snap(b);
    verify("asset-replace", {
      switched,
      reverted: back.text === loaded.text,
      originalIntact: await matches(b, art, initial),
    });
    const fixed = new Date("2024-01-03T06:07:08.000Z");
    await utimes(file(a), fixed, fixed);
    const copy1 = await snap(a),
      copy2 = await snap(a);
    await update(a, copy1, { ...blank, name: "外部编辑" });
    const rejected = await code(() =>
      update(a, copy2, { ...blank, name: "过期编辑" }),
    );
    verify("stale-disk", {
      status: rejected,
      savedName: (await snap(a)).doc.name,
    });
    await utimes(file(a), fixed, fixed);
    const older = await snap(a);
    await writeFile(file(a), encoded({ ...blank, name: "新稿编辑" }), "utf8");
    await utimes(file(a), fixed, fixed);
    const newer = await snap(a);
    verify("same-stat", {
      sameStat: older.mtime === newer.mtime && older.size === newer.size,
      contentConflict: older.text !== newer.text,
    });
    let times = 0,
      outcome = "not-saved";
    const ack = { ...blank, name: "确认响应丢失" };
    try {
      times++;
      await update(a, newer, ack);
      throw new Error("lost");
    } catch (e) {
      assert.equal(e.message, "lost");
      const saved = await snap(a);
      if (saved.text === encoded(ack)) outcome = "verified";
    }
    verify("lost-ack", { outcome, timesWritten: times });
    const moved = join(h.projectsPath, "纯内容");
    await mkdir(join(moved, "assets"), { recursive: true });
    await copyFile(file(b), join(moved, "project.json"));
    await copyFile(join(b.path, art), join(moved, art));
    const m = await ws().create({ name: "纯内容", path: moved });
    verify("move-content", {
      newIdentity: b.id !== m.id,
      sameProject: (await snap(m)).text === back.text,
      sameBytes: await matches(m, art, initial),
    });
    const clone = join(h.projectsPath, "含宿主元数据");
    await cp(b.path, clone, { recursive: true });
    verify("clone-marker", {
      status: await code(() =>
        ws().create({ name: "含宿主元数据", path: clone }),
      ),
    });
    await ws().remove({ id: m.id, deleteContent: false });
    verify("detach", {
      registered: (await ws().list()).some((w) => w.id === m.id),
      projectStillOnDisk: await has(file(m)),
      assetStillOnDisk: await has(join(m.path, art)),
    });
    assert.equal(results.size, specs.host.length);
    console.log(
      results.size + " host scenarios passed",
      initial.byteLength +
        " bytes carried, second asset " +
        other.byteLength +
        " bytes",
    );
  } finally {
    await h.close();
  }
});
