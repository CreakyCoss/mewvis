import assert from "node:assert/strict";
import { readFile, rm, utimes, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { createProjectHost } from "./host-fixture.mjs";

const { outputFiles } = await build({
  stdin: {
    contents: [
      'export * from "./main/repository";',
      'export { editorRegistry } from "./main/editor/editors/registry";',
      'export { parseScene } from "./main/editor/core/scene/parse";',
    ].join("\n"),
    resolveDir: fileURLToPath(new URL("../", import.meta.url)),
  },
  bundle: true,
  loader: { ".css": "empty" },
  platform: "node",
  format: "cjs",
  jsx: "automatic",
  write: false,
});

const compiled = { exports: {} };
new Function("require", "module", "exports", outputFiles[0].text)(
  createRequire(import.meta.url),
  compiled,
  compiled.exports,
);

const { createProjectRepository, editorRegistry, parseScene, SCENE_FILENAME } =
  compiled.exports;

test("a scene project reopens after restart and preserves legacy files and external edits", async (t) => {
  const host = await createProjectHost();
  t.after(() => rm(host.root, { recursive: true, force: true }));
  try {
    const repo = createProjectRepository(host.data.workspaces, host.files);
    assert.deepEqual(await repo.list(), []);
    const legacy = await host.data.workspaces.create({
      name: "旧项目",
      path: join(host.projectsPath, "旧项目"),
      exclusive: true,
    });
    const legacyFile = join(legacy.path, "project.json");
    await host.files.writeText(legacyFile, '{"legacy":true}');
    assert.deepEqual(await repo.list(), []);

    const directory = await repo.selectDirectory();
    const blank = await repo.create({ name: "空白项目", directory });
    assert.equal(blank.file.scene.root.name, "空白项目");
    assert.deepEqual(blank.file.scene.root.children, []);
    assert.deepEqual(await repo.list(), [blank.workspace]);
    await assert.rejects(
      repo.create({ name: "无效模板", directory, templateId: "missing" }),
      /所选模板不可用/,
    );

    const project = await repo.create({
      name: "测试项目",
      directory,
      templateId: "story",
    });
    assert.equal(project.workspace.path, join(directory, "测试项目"));
    assert.equal(project.file.scene.root.name, "测试项目");
    assert.equal(project.file.scene.root.children[0].type, "graph");
    assert.deepEqual(await repo.list(), [project.workspace, blank.workspace]);
    await assert.rejects(
      repo.create({ name: "测试项目", directory }),
      /目录已存在/,
    );

    const editor = editorRegistry.resolve(project.file.editorId);
    assert.equal(parseScene(project.file.scene, editor.config).ok, true);
    const scene = structuredClone(project.file.scene);
    scene.root.name = "已编辑的游戏";
    scene.root.children[0].props.entry = "还未创建的段落";
    assert.equal(parseScene(scene, editor.config).ok, false);

    const file = { editorId: editor.id, scene };
    const path = join(project.workspace.path, SCENE_FILENAME);
    const modifiedAt = await repo.save(project, file);
    assert.deepEqual(JSON.parse(await readFile(path, "utf8")), file);

    const externalText = JSON.stringify({
      ...file,
      scene: { ...scene, root: { ...scene.root, name: "外部变更" } },
    });
    await writeFile(path, externalText);
    const changed = new Date(modifiedAt + 10_000);
    await utimes(path, changed, changed);
    await assert.rejects(
      repo.save({ ...project, modifiedAt }, file),
      (error) => error.code === "FILE_CHANGED",
    );
    assert.equal(await readFile(path, "utf8"), externalText);
    assert.equal(await readFile(legacyFile, "utf8"), '{"legacy":true}');
  } finally {
    await host.close(false);
  }

  const reopened = await createProjectHost(host.root);
  try {
    const repo = createProjectRepository(
      reopened.data.workspaces,
      reopened.files,
    );
    const [project, blank] = await repo.list();
    assert.equal(project.name, "测试项目");
    assert.deepEqual((await repo.open(blank.id)).file.scene.root.children, []);
    const { file } = await repo.open(project.id);
    assert.equal(file.scene.root.name, "外部变更");
    assert.equal(file.scene.root.children[0].props.entry, "还未创建的段落");
  } finally {
    await reopened.close(false);
  }
});
