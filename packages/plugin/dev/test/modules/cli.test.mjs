import assert from "node:assert/strict";
import { test } from "node:test";
import {
  mkdtemp,
  readFile,
  writeFile,
  rm,
  mkdir,
  symlink,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { buildExtensionPackage } from "../../src/modules.mjs";
import { createPluginRegistry, readExtensionPackage } from "@mewvis/plugin-host/management";
const exec = promisify(execFile);
const write = (dir, config) => writeFile(join(dir, "plugin.config.ts"), "export default " + JSON.stringify(config));
async function scaffold(dir, id) {
  await mkdir(dir);
  await mkdir(join(dir, "plugin"));
  await writeFile(join(dir, "package.json"),JSON.stringify({name:id, version:"0.1.0", type:"module",scripts:{ prepack:"exit 99" }}));
  await writeFile(join(dir,"plugin/agent.ts"), `import {defineExtension} from "@mewvis/plugin-sdk/agent";
  export default defineExtension({id:"${id}",apiVersion:1,setup(){}});`);
  const config={ displayName:id, permissions:[],contributes:{schemaVersion:2,apiVersion:1,id,modules:{agent:{entry:"./agent.js",capabilities:["commands"]}}}};
  await write(dir,config);
  return config;
}

test("build optional browser module separately, without Node bootstrap or host imports", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-ui-build-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "plugin");
  const pkg = await scaffold(project, "test.ui");
  pkg.contributes.modules.ui = {
    entry: "./ui.js",
    contributions: [
      {
        id: "stats",
        type: "sidebar",
        icon: "chart",
        view: { id: "overview" },
        slot: "session.sidebar",
        title: "Stats",
      },
    ],
  };
  await write(project,pkg);
  await writeFile(
    join(project, "plugin/ui.ts"),
    `import { defineUIExtension } from '@mewvis/plugin-sdk/ui';
     export default defineUIExtension({id:'test.ui',apiVersion:1,mount(root){root.textContent='UI'}});`,
  );
  let built = await buildExtensionPackage(project);
  const source = await readFile(built.modules.ui.entry, "utf8");
  assert.doesNotMatch(source, /node:module|createRequire/);
  assert.ok(built.modules.agent);
  delete pkg.contributes.modules.agent;
  await write(project,pkg);
  await rm(join(project, "plugin/agent.ts"));
  built = await buildExtensionPackage(project);
  assert.equal(built.modules.agent, undefined);
  await assert.rejects(readFile(join(built.root, "agent.js")), {
    code: "ENOENT",
  });
  await writeFile(
    join(project, "plugin/ui.ts"),
    `import {readFile} from 'node:fs'; console.log(readFile);`,
  );
  await assert.rejects(() => buildExtensionPackage(project), /node:fs/);
});

test("one CLI builds an agent plugin without invoking lifecycle scripts and management enforces its switch",async t=>{
  const root=await mkdtemp(join(tmpdir(),"plugin-cli-"));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const project=join(root,"plugin");
  await scaffold(project,"test.hello");
  await writeFile(join(project,".env"),"EXCLUDED=1");
  const cli=fileURLToPath(new URL("../../src/cli.mjs",import.meta.url));
  await exec(process.execPath,[cli,"pack",project]);
  const dir=join(project,"dist/mewvis");
  const built=readExtensionPackage(dir);
  assert.equal(built.manifest.id,"test.hello");
  assert.equal(built.packageJson.scripts,undefined);
  await assert.rejects(readFile(join(dir,".env")),{code:"ENOENT"});
  const manager=createPluginRegistry(join(root,"settings.json"));
  await manager.add(dir);
  await manager.configure("test.hello",{enabled:false});
  assert.equal(manager.list()[0].enabled,false);
  await manager.remove("test.hello");
  assert.deepEqual(manager.list(),[]);
});

test("build does not evaluate code, rejects Pi coupling and preserves unrelated output", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-plugin-boundary-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "project");
  const pkg = await scaffold(project, "test.build");
  await writeFile(
    join(project, "plugin/agent.ts"),
    "throw new Error('must not execute while building'); export default {};\n",
  );
  await buildExtensionPackage(project);
  const other = join(root, "other");
  await mkdir(other);
  await writeFile(join(other, "keep"), "preserved");
  await assert.rejects(
    () => buildExtensionPackage(project, { outputDir: other }),
    /已存在/,
  );
  assert.equal(await readFile(join(other, "keep"), "utf8"), "preserved");
  await rm(join(project, "dist"), { recursive: true });
  await symlink(other, join(project, "dist"));
  await assert.rejects(() => buildExtensionPackage(project), /符号链接/);
  await writeFile(
    join(project, "plugin/agent.ts"),
    "import { x } from '@earendil-works/pi-coding-agent'; console.log(x);",
  );
  await assert.rejects(
    () =>
      buildExtensionPackage(project, { outputDir: join(root, "forbidden") }),
    /不能依赖/,
  );
});

test("plain text contributions build without source files or a runtime entry", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-text-ui-build-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const project = join(root, "plugin");
  const pkg = await scaffold(project, "test.text");
  pkg.contributes.modules = {
    ui: {
      contributions: [
        { id: "ready", slot: "session.status", type: "text", text: "Ready" },
      ],
    },
  };
  await write(project,pkg);
  await rm(join(project, "plugin"), { recursive: true });
  const built = await buildExtensionPackage(project);
  assert.equal(built.modules.ui.entry, undefined);
  assert.deepEqual(
    built.manifest.modules.ui.contributions,
    pkg.contributes.modules.ui.contributions,
  );
  await assert.rejects(readFile(join(built.root, "ui.js")), { code: "ENOENT" });
});
