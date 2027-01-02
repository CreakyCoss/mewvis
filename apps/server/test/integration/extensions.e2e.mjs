import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../../dist/server.js";
import { token } from "../support/helpers.mjs";

test(
  "local plugins can be added, disabled, enabled and removed",
  { timeout: 30_000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "mewvis-local-plugins-"));
    const server = await startServer({
      port: 0,
      token,
      runtime: {
        dataDir: join(root, "data"),
        bundledPluginsPath: join(root, "empty-bundled"),
      },
    });
    t.after(async () => {
      await server.close();
      await rm(root, { recursive: true, force: true });
    });
    const raw = async (name, input = {}) => {
      const response = await fetch(`${server.url}/api/commands/${name}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ input }),
      });
      return { status: response.status, value: await response.json() };
    };
    const call = async (name, input) => {
      const result = await raw(name, input);
      assert.equal(result.status, 200, JSON.stringify(result.value));
      return result.value;
    };
    const path = join(root, "session-info");
    await mkdir(path);
    await writeFile(
      join(path, "package.json"),
      JSON.stringify({
        name: "@fixture/session-info",
        version: "1.0.0",
        type: "module",
        mewvis: {
          ui: { version: 1, kind: "sandbox", entry: "./page.js" },
          permissions: [],
          category: "application",
          contributes: {
            schemaVersion: 1,
            id: "test.session-info",
            protocolVersion: 1,
            host: { required: ["session.read"] },
            modules: {
              ui: {
                entry: "./ui.js",
                contributions: [
                  {
                    id: "overview",
                    type: "sidebar",
                    slot: "session.sidebar",
                    title: "会话信息",
                    icon: "info",
                    view: { id: "overview" },
                  },
                ],
              },
            },
          },
        },
      }),
    );
    await writeFile(
      join(path, "ui.js"),
      'export default {id:"test.session-info",protocolVersion:1,mount(){}};',
    );
    await writeFile(
      join(path, "page.js"),
      'document.body.textContent = "Fixture";',
    );
    assert.deepEqual(await call("list_plugins"), []);
    const { review } = await call("inspect_plugin", { sourcePath: path });
    assert.equal(
      (await raw("install_plugin", { sourcePath: path })).status,
      400,
    );
    assert.equal(
      (await raw("install_plugin", { sourcePath: path, review: "stale" }))
        .status,
      400,
    );
    const installed = await call("install_plugin", {
      sourcePath: path,
      review,
    });
    const added = await call("list_plugins");
    assert.equal(installed.id, added[0].id);
    assert.equal(added.length, 1);
    assert.equal(added[0].id, "@fixture/session-info");
    assert.equal(added[0].moduleId, "test.session-info");
    assert.equal(added[0].hasPage, true);
    const runtime = await call("get_application_runtime", {
      applicationId: installed.id,
    });
    assert.equal(runtime.ui.kind, "sandbox");
    assert.equal(runtime.error, null);
    assert.deepEqual(runtime.tools, []);
    const settings = JSON.parse(
      await readFile(join(root, "data/plugins.json"), "utf8"),
    );
    assert.deepEqual(
      settings.packages.map((item) => item.id),
      [installed.id],
    );
    assert.equal(
      (
        await raw("configure_plugin", {
          id: installed.moduleId,
          enabled: false,
        })
      ).status,
      404,
    );
    assert.equal(added[0].category, "application");
    assert.ok(
      added[0].modules.includes("ui") && added[0].modules.includes("app"),
    );
    assert.equal(added[0].source, "installed");
    assert.equal(
      (await raw("install_plugin", { sourcePath: path })).status,
      409,
    );

    const workspace = await call("create_workspace", {
      name: "本地插件测试",
      path: join(root, "workspace"),
    });
    const panel = (await call("list_extension_ui_contributions")).find(
      (item) => item.extensionId === added[0].moduleId,
    );
    assert.ok(panel);
    const view = await call("open_extension_view", {
      workspacePath: workspace.path,
      chatId: "local-test",
      id: panel.extensionId,
      contributionId: panel.id,
      viewId: panel.view.id,
    });
    assert.match(view.source, /test.session-info/);
    const snapshot = await call("query_extension_view", {
      token: view.token,
      method: "session.read",
      requestId: 1,
    });
    assert.deepEqual(snapshot.messages, []);
    assert.deepEqual(snapshot.runs, []);
    assert.equal(snapshot.truncated, false);
    assert.equal(
      (
        await raw("query_extension_view", {
          token: view.token,
          method: "session.read",
          requestId: 1,
          chatId: "other",
        })
      ).status,
      400,
    );
    await call("configure_plugin", { id: added[0].id, enabled: false });
    assert.deepEqual(await call("list_extension_ui_contributions"), []);
    assert.equal((await call("list_plugins"))[0].enabled, false);
    assert.equal(
      (await raw("get_application_runtime", { applicationId: installed.id }))
        .status,
      403,
    );
    assert.equal(
      (
        await raw("query_extension_view", {
          token: view.token,
          method: "session.read",
          requestId: 1,
        })
      ).status,
      403,
    );
    await call("configure_plugin", { id: added[0].id, enabled: true });
    assert.equal((await call("list_plugins"))[0].enabled, true);
    assert.ok(
      (await call("list_extension_ui_contributions")).some(
        (item) => item.extensionId === added[0].moduleId,
      ),
    );
    await call("close_extension_view", { token: view.token });
    await call("remove_plugin", { id: added[0].id });
    assert.deepEqual(await call("list_plugins"), []);
    const reinstalled = await call("install_plugin", {
      sourcePath: path,
      review,
    });
    await rm(reinstalled.path, { recursive: true });
    assert.ok((await call("list_plugins"))[0].error);
    await call("remove_plugin", { id: reinstalled.id });
    assert.deepEqual(await call("list_plugins"), []);
  },
);

test(
  "bundled plugins are discovered without registration and overrides survive restart",
  { timeout: 60_000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "mewvis-bundled-plugins-"));
    let server;
    t.after(async () => {
      await server?.close();
      await rm(root, { recursive: true, force: true });
    });
    const start = () =>
      startServer({ port: 0, token, runtime: { dataDir: join(root, "data") } });
    server = await start();
    const raw = async (name, input = {}) => {
      const response = await fetch(`${server.url}/api/commands/${name}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify({ input }),
      });
      return { status: response.status, value: await response.json() };
    };
    const call = async (name, input) => {
      const result = await raw(name, input);
      assert.equal(result.status, 200, JSON.stringify(result.value));
      return result.value;
    };
    const records = await call("list_plugins");
    assert.equal(records.length, 16);
    assert.equal(new Set(records.map((item) => item.id)).size, records.length);
    assert.equal(
      records.filter((item) => item.category === "application").length,
      11,
    );
    assert.equal(
      records.find((item) => item.id === "@mewvis/application-projects")
        ?.category,
      "service",
    );
    assert.deepEqual(
      records
        .filter((item) => item.category === "extension")
        .map((item) => item.id)
        .sort(),
      [
        "@mewvis/extension-collaboration",
        "@mewvis/extension-decisions",
        "@mewvis/extension-session-ledger",
        "@mewvis/git",
      ],
    );
    const git = records.find((item) => item.id === "@mewvis/git");
    assert.equal(git.hasPage, false);
    assert.deepEqual(git.modules, ["ui"]);
    assert.deepEqual(git.permissions, ["workspace-files", "process"]);
    const sidebars = (await call("list_extension_ui_contributions")).filter(
      (item) => item.nativePackageId === git.id,
    );
    assert.equal(sidebars.length, 1);
    assert.equal(sidebars[0].slot, "session.sidebar");
    assert.equal(sidebars[0].id, "version");
    assert.equal(sidebars[0].fileDecorations, true);
    assert.equal(
      (
        await raw("open_extension_view", {
          id: git.moduleId,
          contributionId: "version",
          viewId: "version",
        })
      ).status,
      403,
    );
    const reader = records.find((item) => item.id === "@mewvis/rss-reader");
    assert.ok(reader.services.length > 0);
    assert.deepEqual(Object.keys(reader.services[0]).sort(), [
      "audience",
      "description",
      "label",
      "name",
    ]);
    assert.ok(!("entry" in reader));
    assert.ok(
      reader.modules.includes("app") && reader.modules.includes("services"),
    );
    assert.equal(
      records.find((item) => item.id === "@mewvis/extension-collaboration")
        ?.name,
      "角色协作",
    );
    assert.equal(
      records.find((item) => item.id === "@mewvis/extension-decisions")?.name,
      "智能判断",
    );
    assert.ok(
      records.every(
        (item) => item.source === "bundled" && item.enabled && !item.error,
      ),
    );
    for (const path of [
      "plugins.json",
      "extensions.json",
      "apps/registry.json",
    ])
      await assert.rejects(readFile(join(root, "data", path)), {
        code: "ENOENT",
      });
    assert.equal(
      (await raw("remove_plugin", { id: "@mewvis/extension-decisions" }))
        .status,
      400,
    );
    const workspace = await call("create_workspace", {
      name: "内置插件测试",
      path: join(root, "workspace"),
    });
    const target = { workspacePath: workspace.path, chatId: "bundled-test" };
    const decisionCommands = (
      await call("list_extension_commands", target)
    ).commands.filter((item) => item.id.startsWith("mewvis.decisions/"));
    assert.equal(decisionCommands.length, 4);
    assert.ok(decisionCommands.every((item) => item.risk === "low"));
    await call("configure_plugin", {
      id: "@mewvis/extension-decisions",
      enabled: false,
      config: { rules: [] },
    });
    assert.deepEqual(
      (await call("list_extension_commands", target)).commands.filter((item) =>
        item.id.startsWith("mewvis.decisions/"),
      ),
      [],
    );
    await call("configure_plugin", { id: reader.id, enabled: false });
    const settings = JSON.parse(
      await readFile(join(root, "data/plugins.json"), "utf8"),
    );
    assert.deepEqual(Object.keys(settings.bundled).sort(), [
      "@mewvis/extension-decisions",
      reader.id,
    ]);
    await assert.rejects(readFile(join(root, "data/apps/registry.json")), {
      code: "ENOENT",
    });
    await server.close();
    server = undefined;
    server = await start();
    const reloaded = await call("list_plugins");
    const disabledReader = reloaded.find((item) => item.id === reader.id);
    assert.equal(disabledReader.enabled, false);
    assert.deepEqual(disabledReader.services, []);
    const persisted = reloaded.find(
      (item) => item.id === "@mewvis/extension-decisions",
    );
    assert.equal(persisted.enabled, false);
    assert.deepEqual(persisted.config.rules, []);
    await call("configure_plugin", {
      id: "@mewvis/extension-decisions",
      enabled: true,
    });
    assert.equal(
      (await call("list_extension_commands", target)).commands.filter((item) =>
        item.id.startsWith("mewvis.decisions/"),
      ).length,
      4,
    );
  },
);
