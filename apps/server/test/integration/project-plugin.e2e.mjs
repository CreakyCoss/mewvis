import assert from "node:assert/strict";
import {
  mkdtemp,
  realpath,
  rm,
  writeFile,
  mkdir,
  readFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { ServerServices } from "../../dist/bootstrap/services.js";
import { registerCommands } from "../../dist/bootstrap/commands.js";
import { runtimeConfig } from "../../dist/config/runtime.js";

const schema = { type: "object", properties: {}, additionalProperties: false };
const method = { service: "project.notes", major: 1, method: "list" };
const service = {
  ...method,
  name: "local_notes",
  label: "笔记",
  description: "本地笔记",
  risk: "low",
  audience: ["application", "host-chat"],
  input: schema,
  output: {
    ...schema,
    properties: { value: { type: "string" } },
    required: ["value"],
  },
};
const references = [{ id: "notes", label: "笔记", services: [service.name] }];

test("a saved project publishes reviewed native services and references, keeps drafts private and revokes old versions", async (t) => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "mewvis-plugin-test-")),
  );
  const config = runtimeConfig({ dataDir: join(root, "data") });
  const server = new ServerServices(config);
  t.after(async () => {
    await server.shutdown();
    server.dispose();
    await rm(root, { recursive: true, force: true });
  });
  const services = await server.initialize();
  const commands = registerCommands(services);
  const invoke = (key, input) => commands.invoke(key, { input });
  const run = async (name, args) =>
    (
      await invoke("execute_application_ui_tool", {
        applicationId: "@mewvis/application-projects",
        toolName: "app_project_" + name,
        arguments: args,
      })
    ).value;
  const dir = join(root, "project");
  await mkdir(dir);
  let { project } = await run("create", {
    name: "本地笔记",
    description: "",
    template: "data",
    folder: { kind: "empty", path: dir },
  });
  const workspaceId = project.id;
  const applicationId = "@mewvis/application-projects";
  const session = await services.applications.session(applicationId, dir);
  assert.ok(
    session.resources.items[0].tools.every((tool) => !("scope" in tool)),
  );
  const execute = (toolName, args, workspacePath = dir) =>
    server.supervisor.executeApplicationTool(
      {
        taskId: "project-tools",
        workspacePath,
        applicationId,
        command: { params: { resources: { applications: session.resources } } },
      },
      // The caller cannot turn a workspace tool into a global one.
      {
        taskId: "project-tools",
        applicationId,
        toolName,
        arguments: args,
        scope: "global",
      },
    );
  const reference = await execute("app_project_reference", {
    topic: "sdk",
    query: "",
  });
  assert.ok(reference.value.modules.length);
  const current = await execute("app_project_read_project", { workspaceId });
  assert.equal(current.value.project.id, workspaceId);
  await assert.rejects(
    execute("app_project_read_project", { workspaceId }, root),
    /当前应用会话/,
  );
  await assert.rejects(execute("app_project_read_project", {}), /当前应用会话/);
  const write = async (path, content) => {
    ({ project } = await run("write_file", {
      workspaceId,
      baseRevision: project.revision,
      path,
      content,
    }));
  };
  const save = async () => {
    const result = await run("build", { workspaceId });
    assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
    ({ project } = await run("save_version", { workspaceId }));
  };
  const source = (
    value,
  ) => `import {defineApplication,provideStorageReaders} from "@mewvis/plugin-sdk";
    import { label } from "../main/server/notes.js";
    export default defineApplication({name:${JSON.stringify(project.manifest.name)},apply(ctx){
      provideStorageReaders(ctx,()=>[{method:${JSON.stringify(method)},async read(){return {value:label+${JSON.stringify(value)}}}}]);
    }});`;
  await write("main/server/notes.ts", 'export const label:string="笔记";');
  await write("plugin/index.ts", source("1"));
  await write(
    "plugin/services.ts",
    "export default defineServices(" + JSON.stringify([service]) + ");",
  );
  await write(
    "plugin/references.ts",
    "export default defineReferences(" + JSON.stringify(references) + ");",
  );
  await write(
    "plugin.config.ts",
    "export default defineConfig(" +
      JSON.stringify({
        app: {},
        displayName: "本地笔记",
        permissions: ["application-data"],
        entry: "./plugin/index.ts",
        services: "./plugin/services.ts",
        references: "./plugin/references.ts",
      }) +
      ");",
  );
  await save();
  const { artifact } = await run("read_build", { workspaceId, mode: "saved" });
  const activate = (approval) =>
    invoke("activate_application_project", {
      workspaceId,
      mode: "saved",
      buildId: artifact.id,
      sourceHash: artifact.sourceHash,
      approval,
    });
  const { approval } = await activate();
  assert.ok(approval);
  const { application } = await activate(approval);
  const runtime = () =>
    invoke("get_application_runtime", { applicationId: application.id });
  assert.equal((await runtime()).source, "instance");
  await invoke("configure_plugin", { id: applicationId, enabled: false });
  await assert.rejects(runtime(), { code: "NOT_FOUND" });
  await assert.rejects(activate(), { code: "PERMISSION_DENIED" });
  await assert.rejects(
    execute("app_project_reference", { topic: "sdk", query: "" }),
    { code: "PERMISSION_DENIED" },
  );
  await invoke("configure_plugin", { id: applicationId, enabled: true });
  await assert.rejects(runtime(), { code: "NOT_FOUND" });
  assert.equal((await activate()).application.id, application.id);
  const list = async () =>
    (await commands.invoke("list_plugin_references", {})).filter(
      (item) => item.label === "笔记",
    );
  assert.deepEqual(await list(), []);
  const inspect = () => invoke("inspect_project_plugin", { workspaceId });
  const publish = (review) =>
    invoke("publish_project_plugin", { workspaceId, review });
  const first = await inspect();
  assert.equal(first.services.length, 1);
  assert.deepEqual(await list(), []);
  await assert.rejects(publish("forged"));
  const installed = await publish(first.review);
  assert.equal(installed.workspaceId, workspaceId);
  assert.equal(installed.trust, "reviewed");
  assert.equal((await list())[0].pluginId, installed.id);
  const target = {
    pluginId: installed.id,
    referenceId: "notes",
    resourceIds: [],
  };
  const getTool = () =>
    services.applications.chatReferences.submit(
      "notes",
      [target],
      (tools) => tools[0],
    );
  const tool = await getTool();
  const read = (tool) => tool.execute({}, new AbortController().signal);
  assert.deepEqual(await read(tool), { value: "笔记1" });
  assert.ok(
    (
      await invoke("get_application_ui_document", {
        applicationId: installed.id,
        connectServices: true,
      })
    ).script,
  );
  const consumer = join(root, "notes-page");
  await mkdir(consumer);
  await writeFile(join(consumer, "ui.js"), 'document.title="notes"');
  const spec = {
    name: "@example/consumer",
    type: "module",
    version: "1.0.0",
    mewvis: {
      permissions: [],
      ui: { version: 1, kind: "sandbox", entry: "./ui.js" },
      requires: [{ service: method.service, major: 1, methods: ["list"] }],
    },
  };
  await writeFile(join(consumer, "package.json"), JSON.stringify(spec));
  const { review } = await invoke("inspect_plugin", { sourcePath: consumer });
  await assert.rejects(invoke("install_plugin", { sourcePath: consumer }));
  await invoke("install_plugin", { sourcePath: consumer, review });
  const page = () =>
    invoke("get_application_ui_document", {
      applicationId: spec.name,
      connectServices: true,
    });
  const connection = (await page()).serviceConnection;
  assert.ok(connection);
  const readPage = (connection, ref = method) =>
    commands.invoke("read_application_service", {
      connection,
      request: { ...ref, requestId: "read", input: {} },
    });
  assert.deepEqual(await readPage(connection), {
    ok: true,
    value: { value: "笔记1" },
  });
  assert.equal(
    (await readPage(connection, { ...method, method: "secret" })).code,
    "DENIED",
  );
  await write("plugin/index.ts", source("2"));
  await save();
  await assert.rejects(publish(first.review));
  assert.deepEqual(await read(tool), { value: "笔记1" });
  await publish((await inspect()).review);
  assert.equal(tool.active(), false);
  assert.equal((await readPage(connection)).code, "REVOKED");
  assert.deepEqual(await readPage((await page()).serviceConnection), {
    ok: true,
    value: { value: "笔记2" },
  });
  const second = await getTool();
  assert.deepEqual(await read(second), { value: "笔记2" });
  await invoke("configure_plugin", { id: installed.id, enabled: false });
  assert.equal(second.active(), false);
  await assert.rejects(page(), { code: "PLUGIN_DEPENDENCY" });
  assert.deepEqual(await list(), []);
  await invoke("configure_plugin", { id: installed.id, enabled: true });
  const beforeEdit = (await page()).serviceConnection;
  const previousTool = await getTool();
  const native = join(installed.path, "plugin/index.js");
  await writeFile(native, (await readFile(native, "utf8")) + "\n// changed");
  assert.deepEqual(await list(), []);
  assert.equal((await readPage(beforeEdit)).code, "REVOKED");
  await assert.rejects(read(previousTool));
  await assert.rejects(getTool(), { code: "PERMISSION_DENIED" });
  await invoke("remove_plugin", { id: installed.id });
});
