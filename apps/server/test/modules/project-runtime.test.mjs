import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { projectProviderId } from "../../dist/modules/plugins/system.js";
const projectServiceId = projectProviderId();
import { randomUUID } from "node:crypto";
import { PluginRegistry } from "../../dist/modules/plugins/registry.js";
import { activateProject } from "../../dist/modules/applications/project-runtime.js";

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "mewvis-project-grants-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const provider = {
    id: projectServiceId,
    source: "bundled",
    enabled: true,
    permissions: [],
    projectBuilds: {
      read: "read_custom_snapshot",
      package: "pack_custom_snapshot",
    },
  };
  const packages = new PluginRegistry(join(root, "apps"));
  const lookup = packages.get.bind(packages);
  packages.get = async (id) =>
    id === projectServiceId ? provider : lookup(id);
  const workspaceId = randomUUID();
  const input = {
    workspaceId,
    buildId: randomUUID(),
    sourceHash: "abc",
    mode: "draft",
  };
  const manifest = {
    name: "@mewvis/story",
    displayName: "我的应用",
    version: "1.0.0",
    description: "",
    permissions: ["application-data"],
    ui: { layout: "workspace" },
  };
  const snapshots = [];
  const revoked = [];
  const host = {
    async invoke(command, request) {
      if (command === "instanceCatalog") {
        snapshots.push(request.instances);
        return;
      }
      assert.equal(command, "execute");
      assert.equal(request.applicationId, projectServiceId);
      assert.equal(request.toolName, "read_custom_snapshot");
      assert.equal(request.arguments.workspaceId, workspaceId);
      assert.equal(request.arguments.metadataOnly, true);
      return {
        value: {
          artifact: {
            projectId: workspaceId,
            id: input.buildId,
            sourceHash: input.sourceHash,
            manifest: structuredClone(manifest),
          },
        },
      };
    },
  };
  const activate = (overrides = {}) =>
    activateProject({ ...input, ...overrides }, packages, host, async (id) => {
      revoked.push(id);
    });
  return { packages, manifest, provider, snapshots, revoked, activate, host };
}

test("本地应用使用独立身份和经确认的构建权限，预览与正式运行分开保存", async (t) => {
  const { activate, packages, manifest, provider, snapshots } = await setup(t);
  await assert.rejects(activate({ workspaceId: "invalid" }), /项目 ID/);
  await assert.rejects(activate({ mode: "unknown" }), /运行模式/);
  await assert.rejects(activate({ buildId: randomUUID() }), /构建已变更/);
  await assert.rejects(activate({ sourceHash: "outdated" }), /构建已变更/);
  const { approval } = await activate({
    permissions: ["chat"],
    approval: "yes",
  });
  assert.ok(approval);
  assert.equal(packages.instances.size, 0);
  assert.equal(snapshots.length, 0);
  const { application: preview } = await activate({
    approval,
    permissions: ["chat"],
  });
  assert.notEqual(preview.id, manifest.name);
  assert.match(preview.id, /^@mewvis-project\/preview-/);
  assert.deepEqual(preview.permissions, manifest.permissions);
  assert.deepEqual(preview.tools, []);
  assert.equal(preview.ui.layout, "workspace");
  await packages.authorize(preview.id, "application-data");
  await assert.rejects(packages.authorize(preview.id, "chat"), /未声明/);
  assert.deepEqual((await activate()).application, preview);
  assert.equal(snapshots.length, 1);
  const { application: live } = await activate({ mode: "saved" });
  assert.match(live.id, /^@mewvis-project\/live-/);
  assert.equal(snapshots.at(-1).length, 2);
  packages.instances.release(projectServiceId);
  assert.equal((await activate({ mode: "saved" })).application.id, live.id);
  provider.enabled = false;
  await assert.rejects(
    packages.authorize(live.id, "application-data"),
    /未启用/,
  );
  await assert.rejects(activate(), /未启用/);
});

test("权限与 Agent 访问范围变更分别复核，撤销旧会话，不信任非内置项目服务", async (t) => {
  const { activate, manifest, provider, revoked, packages, host } =
    await setup(t);
  const { approval } = await activate();
  const { application } = await activate({ approval });
  manifest.permissions.push("chat");
  const changed = await activate({ approval });
  assert.ok(changed.approval && changed.approval !== approval);
  await assert.rejects(packages.authorize(application.id, "chat"), /未声明/);
  await activate(changed);
  assert.deepEqual(revoked, [application.id]);
  await packages.authorize(application.id, "chat");
  manifest.permissions.reverse();
  assert.ok((await activate()).application);
  assert.deepEqual(revoked, [application.id]);
  manifest.agentAccess = { filesystem: { read: [{ base: "workspace" }] } };
  const access = await activate(changed);
  assert.ok(access.approval && access.approval !== changed.approval);
  assert.deepEqual(
    (await activate(access)).application.agentAccess,
    manifest.agentAccess,
  );
  provider.source = "installed";
  await assert.rejects(activate(), /服务不可用/);
  provider.source = "bundled";
  const invoke = host.invoke;
  host.invoke = async (event, args) => {
    if (event === "instanceCatalog") throw new Error("沙箱未就绪");
    return invoke(event, args);
  };
  await assert.rejects(activate({ mode: "saved" }), /沙箱未就绪/);
  assert.equal(packages.instances.size, 1);
});

test("沙箱只采纳页面字段，拒绝伪造提供者、路径和无效权限", async (t) => {
  const { activate, manifest, provider, packages, snapshots } = await setup(t);
  Object.assign(manifest, {
    id: provider.id,
    entry: "fake.js",
    tools: ["fake"],
    source: "bundled",
  });
  const { application } = await activate(await activate());
  assert.equal(application.source, "instance");
  assert.equal(application.entry, undefined);
  assert.deepEqual(application.tools, []);
  const publish = () => assert.fail("不允许发布无效实例");
  for (const [owner, key] of [
    [provider, "../untrusted"],
    [{ ...provider, id: "@example/untrusted" }, "preview"],
    [{ ...provider, source: "installed" }, "preview"],
    [{ ...provider, enabled: false }, "preview"],
  ]) {
    await assert.rejects(
      packages.instances.activate(owner, key, manifest, publish, publish),
      /无效的插件实例/,
    );
  }
  for (const change of [
    { permissions: ["unknown"] },
    { permissions: ["chat", "chat"] },
    { permissions: [], agentAccess: { invalid: true } },
    { permissions: [], agentAccess: null, headless: true },
  ]) {
    Object.assign(manifest, change);
    await assert.rejects(activate(), /沙箱实例声明无效/);
  }
  assert.equal(snapshots.length, 1);
  delete provider.projectBuilds;
  await assert.rejects(activate(), /项目服务不可用/);
});
