import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSessionHostAdapter } from "@mewvis/plugin-host/services/session";
import { Plugins } from "../../dist/modules/plugins/service.js";
import { PluginRegistry } from "../../dist/modules/plugins/registry.js";

test("UI view leases bind session reads, filter private data, and revoke pending results", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-ui-views-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pkg = join(root, "plugin");
  await mkdir(pkg);
  const manifest = {
    name: "test.ui",
    version: "1.0.0",
    type: "module",
    mewvis: {
      permissions: [],
      contributes: {
        schemaVersion: 1,
        protocolVersion: 1,
        id: "test.ui",
        host: { required: ["session.read"] },
        modules: {
          ui: {
            entry: "ui.js",
            contributions: [
              {
                id: "stats",
                title: "Stats",
                type: "sidebar",
                icon: "chart",
                view: { id: "overview" },
                slot: "session.sidebar",
              },
            ],
          },
        },
      },
    },
  };
  const save = () =>
    writeFile(join(pkg, "package.json"), JSON.stringify(manifest));
  await save();
  await writeFile(
    join(pkg, "ui.js"),
    "throw new Error('server must never execute UI');",
  );
  let calls = 0,
    changes = 0,
    blocked;
  const targets = [];
  const ledger = {
    sessionRootDir: "/internal/path",
    runtimeInstructions: [{ content: "secret" }],
    messages: [
      { messageRecordId: "u1", role: "user", content: "hello", timestamp: 1 },
      {
        messageRecordId: "a1",
        role: "assistant",
        content: "world",
        timestamp: 2,
      },
      {
        messageRecordId: "p1",
        role: "assistant",
        content: "private",
        metadata: { scope: "agent_private" },
      },
      { messageRecordId: "s1", role: "system", content: "system prompt" },
    ],
    runtimeLinks: [
      {
        linkId: "r1",
        messageRecordIds: ["u1", "a1"],
        status: "done",
        startedAt: 1,
        endedAt: 2,
      },
      { linkId: "r2", messageRecordIds: ["p1"], status: "done" },
    ],
  };
  const service = new Plugins(new PluginRegistry(join(root, "data", "apps")), {
    changed() {
      changes++;
    },
    host: createSessionHostAdapter({
      async readSession(target) {
        calls++;
        targets.push(target);
        if (blocked) await blocked;
        return ledger;
      },
    }),
  });
  const commands = service.commands();
  const installed = await commands.install_plugin({
    sourcePath: pkg,
    review: (await commands.inspect_plugin({ sourcePath: pkg })).review,
  });
  assert.equal(changes, 1);
  assert.deepEqual((await commands.list_plugins({}))[0].modules, ["ui"]);
  assert.equal((await commands.list_plugins({}))[0].error, null);
  const panels = await commands.list_extension_ui_contributions({});
  assert.equal(panels[0].title, "Stats");
  const open = () =>
    commands.open_extension_view({
      id: "test.ui",
      contributionId: "stats",
      viewId: "overview",
      workspacePath: root,
      chatId: "a",
    });
  await assert.rejects(
    commands.open_extension_view({
      id: "test.ui",
      contributionId: "stats",
      viewId: "undeclared",
      workspacePath: root,
      chatId: "a",
    }),
    /插件视图已停用或过期/,
  );
  await assert.rejects(
    commands.open_extension_view({
      id: "test.ui",
      contributionId: "undeclared",
      viewId: "overview",
      workspacePath: root,
      chatId: "a",
    }),
    /插件视图已停用或过期/,
  );
  let view = await open();
  assert.equal(view.contributionId, "stats");
  assert.equal(view.viewId, "overview");
  const query = () =>
    commands.query_extension_view({
      token: view.token,
      method: "session.read",
      requestId: 1,
    });
  const snapshot = await query();
  assert.deepEqual(
    snapshot.messages.map((item) => item.id),
    ["u1", "a1"],
  );
  assert.deepEqual(
    snapshot.runs.map((item) => item.id),
    ["r1"],
  );
  assert.doesNotMatch(
    JSON.stringify(snapshot),
    /private|secret|internal|system prompt/,
  );
  assert.deepEqual(targets[0], { workspacePath: root, chatId: "a" });
  await assert.rejects(
    commands.query_extension_view({
      token: view.token,
      method: "session.read",
      requestId: 1,
      chatId: "b",
    }),
    /未知字段/,
  );
  await assert.rejects(
    commands.query_extension_view({
      token: view.token,
      method: "session.delete",
      requestId: 1,
    }),
    /未获得/,
  );
  assert.equal(calls, 1);
  let release;
  blocked = new Promise((resolve) => {
    release = resolve;
  });
  const pending = query();
  await assert.rejects(query(), /进行中/);
  await commands.configure_plugin({ id: "test.ui", enabled: false });
  release();
  await assert.rejects(pending, /已取消/);
  await assert.rejects(query(), /停用或过期/);
  assert.deepEqual(await commands.list_extension_ui_contributions({}), []);
  await assert.rejects(open(), /停用或过期/);
  await commands.configure_plugin({ id: "test.ui", enabled: true });
  view = await open();
  assert.notEqual(
    (await commands.list_extension_ui_contributions({}))[0].revision,
    panels[0].revision,
  );
  await commands.close_extension_view({ token: view.token });
  await assert.rejects(query(), /停用或过期/);
  manifest.mewvis.contributes.host.required = [];
  await writeFile(
    join(installed.path, "package.json"),
    JSON.stringify(manifest),
  );
  await assert.rejects(open(), /停用或过期/);
  await commands.remove_plugin({ id: "test.ui" });
  await writeFile(join(pkg, "package.json"), JSON.stringify(manifest));
  const { review } = await commands.inspect_plugin({ sourcePath: pkg });
  await commands.install_plugin({ sourcePath: pkg, review });
  view = await open();
  await assert.rejects(query(), /未获得/);
  await commands.remove_plugin({ id: "test.ui" });
  await assert.rejects(query(), /停用或过期/);
});

test("text contributions are discoverable without a JS entry and cannot open executable views", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-text-views-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pkg = join(root, "plugin");
  await mkdir(pkg);
  await writeFile(
    join(pkg, "package.json"),
    JSON.stringify({
      name: "test.text",
      version: "1.0.0",
      type: "module",
      mewvis: {
        permissions: [],
        contributes: {
          schemaVersion: 1,
          protocolVersion: 1,
          id: "test.text",
          modules: {
            ui: {
              contributions: [
                {
                  id: "ready",
                  slot: "session.status",
                  type: "text",
                  text: "Ready",
                },
              ],
            },
          },
        },
      },
    }),
  );
  const service = new Plugins(new PluginRegistry(join(root, "data", "apps")));
  const commands = service.commands();
  await commands.install_plugin({
    sourcePath: pkg,
    review: (await commands.inspect_plugin({ sourcePath: pkg })).review,
  });
  const [contribution] = await commands.list_extension_ui_contributions({});
  assert.equal(contribution.type, "text");
  assert.equal(contribution.text, "Ready");
  assert.equal((await commands.list_plugins({}))[0].error, null);
  await assert.rejects(
    commands.open_extension_view({
      id: "test.text",
      contributionId: "ready",
      viewId: "overview",
      workspacePath: root,
      chatId: "a",
    }),
    /停用或过期/,
  );
  await commands.configure_plugin({ id: "test.text", enabled: false });
  assert.deepEqual(await commands.list_extension_ui_contributions({}), []);
});

test("native sidebars belong to the distribution even when an installed package copies the IDs", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-native-sidebar-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const pkg = join(root, "external");
  await mkdir(pkg);
  const commands = new Plugins(
    new PluginRegistry(join(root, "data", "apps")),
  ).commands();
  const panel = {
    type: "sidebar",
    slot: "session.sidebar",
    id: "version",
    title: "版本",
    icon: "git-branch",
    view: { id: "version" },
  };
  const inspect = async (ui) => {
    await writeFile(
      join(pkg, "package.json"),
      JSON.stringify({
        name: "@mewvis/git",
        version: "1.0.0",
        type: "module",
        bundled: true,
        mewvis: {
          permissions: [],
          contributes: {
            schemaVersion: 1,
            protocolVersion: 1,
            id: "mewvis.git",
            modules: { ui },
          },
        },
      }),
    );
    return commands.inspect_plugin({ sourcePath: pkg });
  };
  await writeFile(join(pkg, "ui.js"), "throw new Error('never execute')");
  await assert.rejects(
    inspect({ native: true, contributions: [panel] }),
    /原生视图/,
  );
  await assert.rejects(
    inspect({
      entry: "./ui.js",
      workspace: { actions: true },
      contributions: [panel],
    }),
    /清单无效/,
  );
  await assert.rejects(
    inspect({ native: true, entry: "./ui.js", contributions: [panel] }),
    /清单无效/,
  );
  await assert.rejects(
    inspect({
      entry: "./ui.js",
      contributions: [{ ...panel, nativePackageId: "@mewvis/git" }],
    }),
    /清单无效/,
  );
  // Even without a bundled copy to collide with, a sandbox cannot acquire a native binding.
  const { review } = await inspect({
    entry: "./ui.js",
    contributions: [panel],
  });
  await commands.install_plugin({ sourcePath: pkg, review });
  const [sandbox] = await commands.list_extension_ui_contributions({});
  assert.equal(sandbox.extensionId, "mewvis.git");
  assert.equal(sandbox.nativePackageId, undefined);
  const lease = await commands.open_extension_view({
    id: sandbox.extensionId,
    contributionId: panel.id,
    viewId: panel.id,
    workspacePath: root,
    chatId: "test",
  });
  assert.match(lease.source, /never execute/);
  await commands.close_extension_view({ token: lease.token });
});
