import assert from "node:assert/strict";
import { test } from "node:test";
import {
  link,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { fixture } from "./fixture.mjs";

const png =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHHcAAAAASUVORK5CYII=";
const metadata = (root) => join(root, ".workshop/project.json");
const readMeta = async (root) =>
  JSON.parse(await readFile(metadata(root), "utf8"));
const read = async (run, workspaceId, kind) =>
  (await run("read_image", { workspaceId, kind })).src;
const url = async (root, ref, type = "svg+xml") =>
  "data:image/" +
  type +
  ";base64," +
  (await readFile(join(root, ref))).toString("base64");

test("创建项目将两张默认图片写入自己的 assets，列表和源码工具只返回引用", async (t) => {
  const { root, run, inspect, records } = await fixture(t);
  const { project } = await run("create", {
    name: "默认图片",
    description: "",
    folder: await inspect(root),
  });
  const { icon, cover, id } = await readMeta(root);
  const presets = await run("image_presets");
  assert.equal(Object.keys(presets.icon).length, 12);
  assert.equal(Object.keys(presets.cover).length, 6);
  assert.equal(await url(root, icon), presets.icon.ai);
  assert.equal(await url(root, cover), presets.cover.dawn);
  assert.equal(project.icon, icon);
  assert.equal(project.cover, cover);
  assert.equal(
    project.files.some((f) => f.includes("assets/")),
    false,
  );
  for (const data of [
    await run("list"),
    await run("read_project", { workspaceId: id }),
    await readMeta(root),
  ]) {
    assert.doesNotMatch(JSON.stringify(data), /data:image/);
  }
  records.clear();
  await run("open", { path: root, id });
  const newBytes = Buffer.from(presets.icon.ai.split(",")[1], "base64")
    .toString()
    .replace("<defs>", "<title>本地</title><defs>");
  assert.ok(newBytes.includes("本地"));
  await writeFile(join(root, icon), newBytes);
  assert.equal(await read(run, id, "icon"), await url(root, icon));
  assert.notEqual(await read(run, id, "icon"), presets.icon.ai);
  assert.equal(await read(run, id, "cover"), await url(root, cover));
  await assert.rejects(
    run("read_file", { workspaceId: id, path: "../" + icon }),
    /文件名/,
  );
});

test("预设和上传可混用，切换版本及重开不会丢失图片，更换单项不改动另一项", async (t) => {
  const { root, run, inspect, records } = await fixture(t);
  const { project } = await run("create", {
    name: "混合",
    description: "",
    folder: await inspect(root),
    icon: png,
    cover: "orbit",
  });
  const workspaceId = project.id;
  const call = (name, input = {}) => run(name, { workspaceId, ...input });
  const presets = await run("image_presets");
  assert.equal(await url(root, project.icon, "png"), png);
  assert.equal(await url(root, project.cover), presets.cover.orbit);
  await call("build");
  const { project: saved } = await call("save_version");
  const updated = await call("update_images", { cover: png });
  assert.equal(updated.icon, project.icon);
  assert.equal(await url(root, updated.cover, "png"), png);
  assert.equal((await readMeta(root)).revision, saved.revision + 1);
  assert.equal((await readMeta(root)).savedVersionId, saved.savedVersionId);
  assert.equal(
    (await call("read_build", { mode: "saved" })).artifact.id,
    saved.savedVersionId,
  );
  const next = await call("update_images", { icon: "travel" });
  assert.equal(next.cover, updated.cover);
  assert.deepEqual((await call("read_project")).project.changedFiles, []);
  assert.equal((await readdir(join(root, "assets"))).length, 2);
  await call("restore_version", {
    versionId: saved.savedVersionId,
    baseRevision: (await readMeta(root)).revision,
  });
  records.clear();
  const reopened = (await run("open", { id: workspaceId, path: root })).project;
  assert.equal(reopened.cover, next.cover);
  assert.deepEqual(reopened.changedFiles, []);
  const config = await readFile(join(root, "plugin.config.ts"), "utf8");
  assert.ok(config.includes(next.cover) && config.includes(next.icon));
  assert.equal(await read(run, workspaceId, "icon"), presets.icon.travel);
  assert.equal(await read(run, workspaceId, "cover"), png);
});

test("清单只识别文件路径，缺图不补写，单独更换封面只保存封面", async (t) => {
  const { root, run, create } = await fixture(t);
  const { id } = await create("旧工程");
  const old = await readMeta(root);
  old.icon = "note";
  delete old.cover;
  await writeFile(metadata(root), JSON.stringify(old));
  const dir = join(root, "assets");
  await rm(dir, { recursive: true });
  const presets = await run("image_presets");
  const { project } = await run("open", { id, path: root });
  const { projects } = await run("list");
  for (const item of [project, projects[0]]) {
    assert.equal(item.icon, undefined);
    assert.equal(item.cover, undefined);
  }
  assert.equal(await read(run, id, "icon"), null);
  assert.equal(await read(run, id, "cover"), null);
  assert.deepEqual(await readMeta(root), old);
  assert.ok(!(await readdir(root)).includes("assets"));
  await mkdir(dir);
  await writeFile(join(dir, "icon.svg"), "user file");
  const next = await run("update_images", { workspaceId: id, cover: "forest" });
  assert.equal(next.icon, undefined);
  assert.equal(await read(run, id, "icon"), null);
  assert.equal(await url(root, next.cover), presets.cover.forest);
  assert.deepEqual(
    (await readdir(dir)).sort(),
    [next.cover.split("/").pop(), "icon.svg"].sort(),
  );
  assert.equal(await readFile(join(dir, "icon.svg"), "utf8"), "user file");
});

test("拒绝非法或过大的图片，创建前完整校验，失败不替换任何一项", async (t) => {
  const { root, run, create, inspect } = await fixture(t);
  const folder = await inspect(root);
  const bad = [
    "../private.svg",
    "https://example.org/cover.png",
    "__proto__",
    123,
    null,
    "data:image/svg+xml;base64,PHN2Zy8+",
    "data:image/png;base64,ZmFrZQ==",
    "data:image/webp;base64," + "a".repeat(700000),
  ];
  for (const cover of bad) {
    await assert.rejects(
      run("create", {
        name: "无效",
        description: "",
        icon: "travel",
        cover,
        folder,
      }),
      /封面/,
    );
  }
  assert.deepEqual(await readdir(root), []);
  const { id } = await create("完整");
  const before = await readMeta(root);
  await assert.rejects(
    run("update_images", { workspaceId: id, icon: "ai", cover: "fake" }),
    /封面/,
  );
  await assert.rejects(
    run("read_image", { workspaceId: id, kind: "../image" }),
    /图片类型/,
  );
  assert.deepEqual(await readMeta(root), before);
});

test("项目图片拒绝链接和越界，异常图片不阻断项目读取或启动", async (t) => {
  const { root, run, create } = await fixture(t);
  const { id, icon } = await create("链接");
  const image = join(root, icon);
  const alt = join(root, "original");
  await rename(image, alt);
  await symlink(alt, image);
  assert.equal(await read(run, id, "icon"), null);
  await rm(image);
  await link(alt, image);
  assert.equal(await read(run, id, "icon"), null);
  const dir = join(root, "assets");
  const real = join(root, "elsewhere");
  await rename(dir, real);
  await symlink(real, dir, "dir");
  assert.equal(await read(run, id, "icon"), null);
  await assert.rejects(
    run("update_images", { workspaceId: id, icon: "ai" }),
    /符号链接/,
  );
  const bad = { ...(await readMeta(root)), icon: "./assets/../original" };
  await writeFile(metadata(root), JSON.stringify(bad));
  assert.equal(await read(run, id, "icon"), null);
  assert.equal((await run("list")).projects[0].error, undefined);
  assert.equal((await run("build", { workspaceId: id })).ok, true);
});

test("两张图片一起保存时，第二张写入失败会撤回第一张并保留原始清单", async (t) => {
  const { root, run, create, inspect } = await fixture(t);
  const { id } = await create("当前项目");
  const before = await readMeta(root);
  const parent = join(root, "another");
  await mkdir(parent);
  const { project: other } = await run("create", {
    name: "另一个项目",
    description: "",
    folder: await inspect(parent),
    cover: "orbit",
  });
  const conflict = join(root, other.cover);
  await writeFile(conflict, "手工放入的同名文件");
  const files = await readdir(join(root, "assets"));
  await assert.rejects(
    run("update_images", { workspaceId: id, icon: "game", cover: "orbit" }),
    /占用/,
  );
  assert.deepEqual(await readMeta(root), before);
  assert.deepEqual(await readdir(join(root, "assets")), files);
  assert.equal(await readFile(conflict, "utf8"), "手工放入的同名文件");
});
