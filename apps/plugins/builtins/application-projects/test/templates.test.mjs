import assert from "node:assert/strict";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join, dirname } from "node:path";
import { test } from "node:test";
import {
  readAuthoringFiles,
  readProjectTemplate,
  renderProject,
} from "@mewvis/plugin-dev/templates";
import { fixture } from "./fixture.mjs";

test("内置应用公共入口直接引用 plugin-dev 的三份规范", async () => {
  const path = new URL("../../AGENTS.md", import.meta.url);
  const content = await readFile(path, "utf8");
  const links = [...content.matchAll(/\]\(([^)]+)\)/g)].map(
    ([, href]) => new URL(href, path).href,
  );
  const source = new URL(
    "../authoring/",
    import.meta.resolve("@mewvis/plugin-dev/templates"),
  );
  for (const name of ["AGENTS.md", "sdk.md", "ui.md"])
    assert.ok(links.includes(new URL(name, source).href), name);
});

for (const [template, permissions] of [
  ["data", ["application-data"]],
  ["chat", ["chat", "application-workspaces"]],
]) {
  test(
    template + " 与命令行使用同一套项目文件，构建后保留声明的权限",
    async (t) => {
      const { root, run, inspect } = await fixture(t);
      const name = "本地应用 $&";
      const { project } = await run("create", {
        name,
        description: "描述",
        template,
        folder: await inspect(root),
      });
      const workspaceId = project.id;
      assert.equal(project.template, template);
      assert.equal(project.entry, "main/App.tsx");
      assert.equal(project.sourceRoot, ".");
      assert.ok(!Object.hasOwn(project, "customGuides"));
      assert.deepEqual(project.manifest.permissions, permissions);
      const expected = renderProject(await readProjectTemplate(template), {
        name: "local-" + workspaceId,
        displayName: name,
        description: "描述",
        icon: project.icon,
        cover: project.cover,
      });
      assert.deepEqual([...project.files].sort(), Object.keys(expected).sort());
      for (const [path, value] of Object.entries(expected))
        assert.equal(await readFile(join(root, path), "utf8"), value, path);
      assert.ok(!(await readdir(root)).includes("node_modules"));
      const build = await run("build", { workspaceId });
      assert.equal(build.ok, true, JSON.stringify(build.diagnostics));
      const { artifact } = await run("read_build", {
        workspaceId,
        mode: "draft",
        metadataOnly: true,
      });
      assert.deepEqual(artifact.manifest, project.manifest);
      assert.equal(artifact.id, build.artifactId);
      assert.equal(artifact.script, undefined);
      assert.equal(artifact.style, undefined);
      assert.equal(
        (await run("read_build", { workspaceId, mode: "saved" })).artifact,
        null,
      );
    },
  );
}

test("打开已有标准项目只登记工作区，不填充模板、安装依赖或执行脚本", async (t) => {
  const { root, run, inspect } = await fixture(t);
  const files = renderProject(await readProjectTemplate("data"), {
    name: "@example/local",
    displayName: "自有页面",
  });
  files["postcss.config.mjs"] = 'throw new Error("不要执行本地脚本")';
  files["main/MyPage.tsx"] = "export default () => <p>原来的页面</p>";
  files["plugin.config.ts"] = files["plugin.config.ts"].replace(
    "app: {",
    'app: {entry:"./main/MyPage.tsx", layout:"workspace",',
  );
  delete files["main/App.tsx"];
  files["AGENTS.md"] = "只用项目已有的日期格式。";
  files["docs/mewvis/sdk.md"] += "\n保留旧数据的版本号。";
  delete files["docs/mewvis/ui.md"];
  for (const [path, value] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), value);
  }
  const other = join(root, "notes.txt");
  await writeFile(other, "用户文件");
  await writeFile(join(root, "docs/mewvis/private.md"), "其他文档");
  const before = await readdir(root);
  assert.deepEqual(await inspect(root), {
    kind: "project",
    name: "自有页面",
    path: root,
  });
  assert.deepEqual(await readdir(root), before);
  const { project } = await run("open", { path: root });
  assert.equal(project.entry, "main/MyPage.tsx");
  assert.equal(project.template, undefined);
  assert.equal(project.manifest.name, "@example/local");
  assert.equal(project.manifest.ui.layout, "workspace");
  assert.deepEqual(project.customGuides, {
    "AGENTS.md": "只用项目已有的日期格式。",
    "docs/mewvis/sdk.md": "保留旧数据的版本号。",
  });
  assert.ok(!project.files.includes("docs/mewvis/private.md"));
  await assert.rejects(
    run("read_file", {
      workspaceId: project.id,
      path: "docs/mewvis/private.md",
    }),
    /文件名/,
  );
  assert.equal((await run("build", { workspaceId: project.id })).ok, true);
  for (const [path, value] of Object.entries(files))
    assert.equal(await readFile(join(root, path), "utf8"), value);
  assert.equal(await readFile(other, "utf8"), "用户文件");
  assert.ok(!project.files.includes("notes.txt"));
  const again = await run("open", { path: root, id: project.id });
  assert.equal(again.project.id, project.id);
  assert.deepEqual(again.project.customGuides, project.customGuides);
  await assert.rejects(readFile(join(root, "docs/mewvis/ui.md")), {
    code: "ENOENT",
  });
});

test("项目规范随外部修改更新，回退应用保留本地约定，构建不会把文档带入页面", async (t) => {
  const { root, create, run, skills } = await fixture(t);
  const { id: workspaceId } = await create("项目规范");
  const exec = (key, args = {}) => run(key, { workspaceId, ...args });
  await exec("build");
  const { project: saved } = await exec("save_version");
  const path = "docs/mewvis/ui.md";
  const content = "专属排版规则" + "行".repeat(2100);
  await writeFile(join(root, path), content);
  const { project: changed } = await exec("read_project");
  assert.equal(changed.revision, saved.revision + 1);
  assert.match(changed.customGuides[path], /^专属排版规则.*已截断）$/);
  assert.ok(changed.customGuides[path].length < content.length);
  assert.equal((await exec("read_file", { path })).file.content, content);
  assert.doesNotMatch(
    skills.get("app-project-authoring").content,
    /专属排版规则/,
  );
  await assert.rejects(
    exec("write_file", { path, content: "覆盖", baseRevision: saved.revision }),
    /更新/,
  );
  const { project: removed } = await exec("delete_file", {
    path: "AGENTS.md",
    baseRevision: changed.revision,
  });
  assert.equal((await exec("build")).ok, true);
  const { artifact } = await exec("read_build", { mode: "draft" });
  assert.doesNotMatch(artifact.script, /专属排版规则|# SDK 使用规范/);
  assert.doesNotMatch(artifact.style, /专属排版规则/);
  const { project } = await exec("restore_version", {
    versionId: saved.savedVersionId,
    baseRevision: removed.revision,
  });
  assert.deepEqual(project.changedFiles, []);
  assert.ok(!project.files.includes("AGENTS.md"));
  assert.equal(await readFile(join(root, path), "utf8"), content);
});

test("读取项目规范不会跟随文档目录的符号链接", async (t) => {
  const { root, create, run } = await fixture(t);
  const { id: workspaceId } = await create("文档链接");
  await rename(join(root, "docs"), join(root, "unmanaged"));
  await symlink(join(root, "unmanaged"), join(root, "docs"), "dir");
  await assert.rejects(run("read_project", { workspaceId }), /符号链接/);
});

test("开发规范复用 SDK 和组件目录，精确编辑会检查唯一匹配和版本", async (t) => {
  const { create, run, skills } = await fixture(t);
  const { id: workspaceId } = await create("文档");
  assert.match(
    skills.get("app-project-authoring").content,
    /app_project_reference/,
  );
  for (const content of Object.values(await readAuthoringFiles()))
    assert.ok(skills.get("app-project-authoring").content.includes(content));
  const { components } = await run("reference", {
    topic: "component",
    query: "Button",
  });
  assert.ok(
    components.some(
      (item) =>
        item.importPath === "design-system/components/ui/button" &&
        item.summary,
    ),
  );
  const sdk = await run("reference", { topic: "sdk", query: "data" });
  assert.equal(sdk.importPath, "@mewvis/plugin-sdk/data");
  assert.match(sdk.declarations, /getApplicationDataClient/);
  const { matches, revision } = await run("search", {
    workspaceId,
    query: "清单还是空的",
  });
  assert.equal(matches.length, 1);
  assert.equal(matches[0].path, "main/App.tsx");
  const edit = {
    workspaceId,
    path: matches[0].path,
    before: "清单还是空的",
    after: "项目 $& 是空的",
    baseRevision: revision,
  };
  await assert.rejects(
    run("edit_file", { ...edit, before: "Button" }),
    /只匹配一次/,
  );
  const { project } = await run("edit_file", edit);
  assert.equal(project.revision, revision + 1);
  assert.equal(
    (await run("search", { workspaceId, query: edit.after })).matches.length,
    1,
  );
  await assert.rejects(run("edit_file", edit), /已更新/);
  await assert.rejects(
    run("read_file", { workspaceId, path: ".workshop/project.json" }),
    /文件名/,
  );
});

test("只解析静态配置，校验权限、入口和 Chat 依赖，诊断不破坏已保存版本", async (t) => {
  const { create, run } = await fixture(t);
  const { id: workspaceId } = await create("原版本");
  const exec = (key, args = {}) => run(key, { workspaceId, ...args });
  await exec("build");
  await exec("save_version");
  const path = "plugin.config.ts";
  const { file } = await exec("read_file", { path });
  let baseRevision = file.revision;
  for (const [content, message] of [
    ['throw new Error("本地代码");\n' + file.content, /静态/],
    [file.content.replace('"application-data"', '"unknown"'), /权限/],
    [file.content.replace('"application-data"', '"chat", "chat"'), /重复/],
    [
      file.content.replace(
        "permissions:",
        "agentAccess: { unsupported:true }, permissions:",
      ),
      /agentAccess/,
    ],
    [
      file.content.replace("app: {", 'app: {entry:"./main/Missing.tsx",'),
      /入口/,
    ],
    [
      file.content.replace(
        "permissions:",
        'entry:"./plugin/index.ts", permissions:',
      ),
      /宿主模块/,
    ],
  ]) {
    ({
      project: { revision: baseRevision },
    } = await exec("write_file", { path, content, baseRevision }));
    const build = await exec("build");
    assert.equal(build.ok, false);
    assert.match(build.diagnostics[0].message, message);
  }
  ({
    project: { revision: baseRevision },
  } = await exec("write_file", { path, content: file.content, baseRevision }));
  await exec("write_file", {
    path: "main/App.tsx",
    content: 'import "@mewvis/plugin-sdk/chat"; export default () => null;',
    baseRevision,
  });
  assert.match((await exec("build")).diagnostics[0].message, /chat 权限/);
  const saved = await exec("read_build", { mode: "saved", metadataOnly: true });
  assert.deepEqual(saved.artifact.manifest.permissions, ["application-data"]);
});

test("草稿更名或调整权限不会提前改变应用库中的运行版本", async (t) => {
  const { create, run } = await fixture(t);
  const { id: workspaceId } = await create("正式名称");
  const exec = (key, args = {}) => run(key, { workspaceId, ...args });
  await exec("build");
  await exec("save_version");
  const path = "plugin.config.ts";
  const { file } = await exec("read_file", { path });
  const content = file.content
    .replace("正式名称", "新的名称")
    .replace('"application-data"', '"application-data", "open-external"');
  const { project } = await exec("write_file", {
    path,
    content,
    baseRevision: file.revision,
  });
  assert.equal(project.name, "新的名称");
  assert.equal((await exec("build")).ok, true);
  const [old] = (await run("list")).projects;
  assert.equal(old.name, "正式名称");
  assert.deepEqual(old.manifest.permissions, ["application-data"]);
  await exec("save_version");
  const [next] = (await run("list")).projects;
  assert.equal(next.name, project.name);
  assert.deepEqual(next.manifest.permissions, project.manifest.permissions);
});

test("标准包名、模块类型与重复声明的错误指向 package.json", async (t) => {
  const { create, run } = await fixture(t);
  const { id: workspaceId } = await create("校验");
  const path = "package.json";
  const { file } = await run("read_file", { workspaceId, path });
  const pkg = JSON.parse(file.content);
  let baseRevision = file.revision;
  for (const [content, expected] of [
    ["{", /格式无效/],
    [JSON.stringify({ ...pkg, type: "commonjs" }), /module/],
    [JSON.stringify({ ...pkg, name: "bad name" }), /包名/],
    [JSON.stringify({ ...pkg, mewvis: { permissions: [] } }), /重复声明/],
  ]) {
    const { project } = await run("write_file", {
      workspaceId,
      path,
      content,
      baseRevision,
    });
    baseRevision = project.revision;
    const { ok, diagnostics } = await run("build", { workspaceId });
    assert.equal(ok, false);
    assert.equal(diagnostics[0].file, path);
    assert.match(diagnostics[0].message, expected);
  }
});

test("无页面项目按已保存源码打包，构建和审核阶段都不执行宿主代码", async (t) => {
  const { create, run } = await fixture(t);
  let project = await create("服务项目");
  const workspaceId = project.id;
  const write = async (path, content) => {
    ({ project } = await run("write_file", {
      path,
      content,
      workspaceId,
      baseRevision: project.revision,
    }));
  };
  await write(
    "plugin/start.ts",
    'throw new Error("must never run during review"); export default ()=>{};',
  );
  await write(
    "plugin.config.ts",
    'export default defineConfig({displayName:"服务项目",permissions:[],entry:"./plugin/start.ts"})',
  );
  const build = await run("build", { workspaceId });
  assert.equal(build.ok, true, JSON.stringify(build.diagnostics));
  await run("save_version", { workspaceId });
  const { files } = await run("package", { workspaceId });
  assert.match(files["plugin/start.js"], /must never run/);
  assert.equal(JSON.parse(files["package.json"]).mewvis.ui, undefined);
  assert.equal(JSON.parse(files["package.json"]).mewvis.category, "service");
  await write(
    "plugin/start.ts",
    'import helper from "../main/App.js"; export default helper;',
  );
  assert.equal((await run("build", { workspaceId })).ok, false);
  assert.equal(
    (await run("package", { workspaceId })).files["plugin/start.js"],
    files["plugin/start.js"],
  );
});
