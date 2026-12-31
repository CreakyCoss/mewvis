import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdir, readdir, readFile, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fixture } from "./fixture.mjs";

test("空目录原地创建，检查和重复打开不会改写源码或重复登记", async (t) => {
  const { root, records, run, inspect, create } = await fixture(t);
  const empty = await inspect(root);
  assert.equal(empty.kind, "empty");
  assert.deepEqual(await readdir(root), []);
  const project = await create("便笺", empty);
  assert.equal((await run("list")).projects[0].directory, root);
  assert.ok(!Object.hasOwn(project, "directory"));
  assert.match(project.icon, /^\.\/assets\/icon-[a-f0-9]+\.svg$/);
  assert.match(project.cover, /^\.\/assets\/cover-[a-f0-9]+\.svg$/);
  assert.equal(project.version, 0);
  const source = join(root, "main", "App.tsx");
  const original = await readFile(source, "utf8");
  const folder = await inspect(root);
  assert.deepEqual(folder, {
    kind: "project",
    name: project.name,
    id: project.id,
    path: root,
  });
  await assert.rejects(run("open", { path: root, id: "stale" }), /已变更/);
  await assert.rejects(create("覆盖", empty), /已更改/);
  records.clear();
  for (let i = 0; i < 2; i++) {
    assert.equal(
      (await run("open", { path: root, id: folder.id })).project.id,
      project.id,
    );
    assert.equal((await run("list")).projects.length, 1);
  }
  assert.equal(await readFile(source, "utf8"), original);
});

test("非空文件夹只创建同名子目录，拒绝覆盖、越界和已变更选择", async (t) => {
  const { root, inspect, create, run } = await fixture(t);
  const empty = await inspect(root);
  const original = join(root, "文档.txt");
  await writeFile(original, "保留");
  await assert.rejects(create("过期选择", empty), /已更改/);
  const parent = await inspect(root);
  assert.equal(parent.kind, "parent");
  for (const name of ["../app", "..", "app/child", "CON", "a?", "abc."])
    await assert.rejects(create(name, parent));
  await create("日历", parent);
  const project = (await run("list")).projects[0];
  assert.equal(project.directory, join(root, "日历"));
  await assert.rejects(create("日历", parent), /已有同名/);
  const link = join(root, "shortcut");
  await symlink(project.directory, link, "dir");
  await assert.rejects(inspect(link), /符号链接/);
  await mkdir(join(root, ".workshop"));
  await assert.rejects(inspect(root));
  assert.equal(await readFile(original, "utf8"), "保留");
});

test("构建、自动保存、独立版本与回退分开，损坏的草稿不影响已保存版本", async (t) => {
  const { run, create, root } = await fixture(t);
  const project = await create("第一版");
  const workspaceId = project.id;
  const exec = (name, args = {}) => run(name, { workspaceId, ...args });
  const saved = async () =>
    (await exec("read_build", { mode: "saved" })).artifact;
  assert.equal(await saved(), null);
  await assert.rejects(exec("save_version"), /构建/);
  assert.equal((await exec("build")).ok, true);
  assert.equal(await saved(), null);
  const first = (await exec("save_version")).project;
  assert.equal(first.version, 1);
  const path = "main/App.tsx";
  const file = (await exec("read_file", { path })).file;
  const next = {
    path,
    baseRevision: file.revision,
    content: "export default ()=><h1>version-two</h1>",
  };
  await exec("write_file", next);
  await assert.rejects(exec("write_file", next), /更新/);
  await assert.rejects(exec("save_version"), /构建/);
  assert.equal((await exec("build")).ok, true);
  assert.equal((await saved()).manifest.displayName, "第一版");
  const second = (await exec("create_version")).project;
  assert.equal(second.version, 2);
  assert.equal(second.versions.length, 2);
  assert.match((await saved()).script, /version-two/);
  const restored = (
    await exec("restore_version", {
      versionId: first.savedVersionId,
      baseRevision: second.revision,
    })
  ).project;
  assert.equal(restored.version, 1);
  assert.equal((await exec("read_file", { path })).file.content, file.content);
  await exec("write_file", {
    path,
    baseRevision: restored.revision,
    content: "export default <",
  });
  const broken = await exec("build");
  assert.ok(!broken.ok && broken.diagnostics.length > 0);
  await writeFile(join(root, path), "x".repeat(131073));
  assert.equal((await run("list")).projects[0].version, 1);
  assert.equal((await saved()).manifest.displayName, "第一版");
});

test("并发确认同一个空文件夹只创建一个项目，不会撤销另一个窗口的登记", async (t) => {
  const { root, inspect, create, run } = await fixture(t);
  const folder = await inspect(root);
  const results = await Promise.allSettled([
    create("窗口一", folder),
    create("窗口二", folder),
  ]);
  assert.equal(results.filter((p) => p.status === "fulfilled").length, 1);
  const { projects } = await run("list");
  assert.equal(projects.length, 1);
  const saved = await inspect(root);
  assert.equal(saved.id, projects[0].id);
  assert.ok(
    (
      await run("read_project", { workspaceId: saved.id })
    ).project.files.includes("main/App.tsx"),
  );
});
