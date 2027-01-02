import assert from "node:assert/strict";
import { test } from "node:test";
import * as fs from "node:fs/promises";
import { join } from "node:path";
import { pluginFixture as fixture } from "../support/plugin-runtime.mjs";
import {
  appId,
  dashboard,
  host,
  item,
  options,
  ref,
  request,
  stranger,
} from "../../../../packages/plugin/host/test/fixtures/items.mjs";

test("Server routes one bound Cordis method and filters requests and results without exposing management commands", async (t) => {
  const { apps, commands, reads, control, board, workbench, marker, mode } =
    await fixture(t);
  assert.equal(
    commands.names.some(
      (name) => name.includes("plugin_read") || name.includes("plugin_service"),
    ),
    false,
  );
  await assert.rejects(apps.host.invoke("plugin.read", request()), {
    code: "PERMISSION_DENIED",
  });
  await assert.rejects(reads.registerRead(options()), {
    code: "PLUGIN_BINDING_INVALID",
  });
  const other = options();
  other.catalog.packages[0].applicationId = "@test/plain";
  assert.ok(board.supports(ref));
  for (const client of [board, workbench])
    assert.deepEqual(await client.call(request()), item);
  const denied = await board.call(request("b"));
  assert.equal(denied.code, "DENIED");
  assert.deepEqual(await board.call(request("unknown")), denied);
  assert.deepEqual(await control.connect(stranger).call(request()), denied);
  assert.equal(
    (await board.call({ ...request(), applicationId: "@test/plain" })).code,
    "INVALID_REQUEST",
  );
  assert.equal(
    (await board.call({ ...request(), method: "write" })).code,
    "INCOMPATIBLE",
  );
  assert.deepEqual((await marker("calls")).trim().split("\n"), ["a", "a"]);
  for (const [state, code] of [
    ["wrong", "INVALID_RESULT"],
    ["large", "INVALID_RESULT"],
    ["error", "FAILED"],
  ]) {
    await mode(state);
    const result = await board.call(request());
    assert.equal(result.code, code);
    assert.doesNotMatch(JSON.stringify(result), /private|乙|甲/);
  }
  control.close();
  await assert.rejects(reads.registerRead(other), {
    code: "PLUGIN_UNAVAILABLE",
  });
});

test("revocation reaches the provider, then restart invalidates old clients and preserves only remaining grants", async (t) => {
  const { apps, control, board, workbench, marker, mode } = await fixture(t);
  await mode("wait");
  const pending = board.call(request());
  const pid = await marker("started");
  control.revoke(dashboard);
  assert.equal((await pending).code, "REVOKED");
  assert.equal(await marker("cancelled"), pid);
  await mode("normal");
  assert.equal((await board.call(request())).code, "DENIED");
  assert.deepEqual(await workbench.call(request()), item);
  await apps.host.stop();
  assert.equal((await workbench.call(request())).code, "REVOKED");
  await Promise.all([control.rebind(), control.rebind()]);
  assert.equal(workbench.supports(ref), false);
  assert.deepEqual(await control.connect(host).call(request()), item);
  assert.equal(
    (await control.connect(dashboard).call(request())).code,
    "DENIED",
  );
});

test("an individual timeout cancels in the child without restarting the shared host", async (t) => {
  const { workbench, board, mode, marker } = await fixture(t, 350);
  await mode("wait");
  assert.equal((await board.call(request())).code, "TIMEOUT");
  assert.equal(await marker("started"), await marker("cancelled"));
  await mode("normal");
  assert.deepEqual(await workbench.call(request()), item);
});

test("consumer cancellation is scoped to the transport call, even when two clients reuse a request ID", async (t) => {
  const { workbench, board, mode, marker } = await fixture(t);
  await mode("wait");
  const controller = new AbortController();
  const pending = board.call(request(), controller.signal);
  const pid = await marker("started");
  await mode("normal");
  assert.deepEqual(await workbench.call(request()), item);
  controller.abort();
  assert.equal((await pending).code, "CANCELLED");
  assert.equal(await marker("cancelled"), pid);
  assert.deepEqual(await board.call(request()), item);
});

test("a provider crash rejects in-flight work and a new child cannot deliver to old clients", async (t) => {
  const { workbench, mode, control } = await fixture(t);
  await mode("crash");
  assert.equal((await workbench.call(request())).code, "REVOKED");
  assert.equal(workbench.supports(ref), false);
  await mode("normal");
  await control.rebind();
  assert.equal((await workbench.call(request())).code, "REVOKED");
  assert.deepEqual(await control.connect(host).call(request()), item);
});

test("toggling a bundled native sidebar preserves live connections to other builtins", async (t) => {
  const { root, commands, board } = await fixture(t);
  const dir = join(root, "apps", "native");
  await fs.mkdir(dir);
  const id = "@test/native";
  await fs.writeFile(
    join(dir, "package.json"),
    JSON.stringify({
      name: id,
      type: "module",
      version: "1.0.0",
      mewvis: {
        permissions: [],
        defaultEnabled: true,
        contributes: {
          id: "test.native",
          schemaVersion: 1,
          protocolVersion: 1,
          modules: {
            ui: {
              native: true,
              contributions: [
                {
                  id: "version",
                  view: { id: "version" },
                  slot: "session.sidebar",
                  type: "sidebar",
                  icon: "git-branch",
                  title: "Test",
                },
              ],
            },
          },
        },
      },
    }),
  );
  assert.deepEqual(await board.call(request()), item);
  for (const enabled of [false, true]) {
    await commands.invoke("configure_plugin", { input: { id, enabled } });
    assert.deepEqual(await board.call(request()), item);
  }
});

test("disabling a provider aborts work, leaves another app available and prevents grant resurrection", async (t) => {
  const { commands, control, reads, board, mode, marker } = await fixture(t);
  await mode("wait");
  const pending = board.call(request());
  await marker("started");
  await commands.invoke("configure_plugin", {
    input: { id: appId, enabled: false },
  });
  assert.equal((await pending).code, "REVOKED");
  assert.equal(board.supports(ref), false);
  assert.deepEqual(
    (await commands.invoke("list_plugins", { input: {} }))
      .filter((p) => p.enabled)
      .map((p) => p.id),
    ["@test/plain"],
  );
  await assert.rejects(control.rebind(), { code: "PLUGIN_REVOKED" });
  await assert.rejects(reads.registerRead(options()), {
    code: "PERMISSION_DENIED",
  });
  await commands.invoke("configure_plugin", {
    input: { id: appId, enabled: true },
  });
  const restored = await reads.registerRead(options());
  assert.equal(
    (await restored.connect(dashboard).call(request())).code,
    "DENIED",
  );
});

test("an installed package with the same ID cannot take over a bundled service", async (t) => {
  const { root, dir, commands, board } = await fixture(t);
  const incoming = join(root, "replacement");
  await fs.cp(dir, incoming, { recursive: true });
  await assert.rejects(
    commands.invoke("install_plugin", { input: { sourcePath: incoming } }),
    { code: "CONFLICT" },
  );
  assert.deepEqual(await board.call(request()), item);
});

test("changing a bundled entry without changing its version requires fresh authorization", async (t) => {
  const { dir, apps, reads, control } = await fixture(t);
  await apps.host.stop();
  await fs.appendFile(join(dir, "index.mjs"), "\n// replacement build\n");
  await assert.rejects(control.rebind(), { code: "PLUGIN_SOURCE_INVALID" });
  const fresh = await reads.registerRead(options());
  assert.equal((await fresh.connect(host).call(request())).code, "DENIED");
});

test("only the actual application document obtains a fresh frame connection and page replacement invalidates grants", async (t) => {
  const { root, apps, control, commands } = await fixture(t, 3000, {
    parent: "",
    child: "document.title='test'",
  });
  const applicationId = "@test/dashboard";
  const page = await control.bindPage(applicationId);
  page.grant(["a"]);
  const load = (connectServices) =>
    commands.invoke("get_application_ui_document", {
      input: { applicationId, connectServices },
    });
  assert.equal((await load(false)).serviceConnection, undefined);
  const first = (await load(true)).serviceConnection;
  const second = (await load(true)).serviceConnection;
  assert.ok(first && second && first !== second);
  const read = (connection) =>
    commands.invoke("read_application_service", {
      connection,
      request: request(),
    });
  assert.deepEqual(await read(first), item);
  assert.throws(
    () =>
      commands.invoke("read_application_service", {
        connection: first,
        applicationId,
        request: request(),
      }),
    { code: "INVALID_ARGUMENT" },
  );
  commands.invoke("disconnect_application_services", { connection: first });
  assert.equal((await read(first)).code, "REVOKED");
  assert.deepEqual(await read(second), item);
  await apps.host.stop();
  await fs.appendFile(
    join(root, "apps/page-dashboard/app-ui.js"),
    ";document.title='changed'",
  );
  await control.rebind();
  assert.equal((await read(second)).code, "REVOKED");
  assert.equal((await load(true)).serviceConnection, undefined);
  assert.throws(() => page.grant(["a"]), { code: "PLUGIN_REVOKED" });
  await control.bindPage(applicationId);
  const fresh = (await load(true)).serviceConnection;
  assert.equal((await read(fresh)).code, "DENIED");
});

test("disabling a consumer invalidates its page and keeps it untrusted after activation", async (t) => {
  const { apps, control, commands } = await fixture(t, 3000, {
    parent: "",
    child: "document.title='test'",
  });
  const applicationId = "@test/dashboard";
  const page = await control.bindPage(applicationId);
  page.grant(["a"]);
  const load = () =>
    commands.invoke("get_application_ui_document", {
      input: { applicationId, connectServices: true },
    });
  const { serviceConnection: connection } = await load();
  const read = () =>
    commands.invoke("read_application_service", {
      connection,
      request: request(),
    });
  assert.deepEqual(await read(), item);
  await commands.invoke("configure_plugin", {
    input: { id: applicationId, enabled: false },
  });
  assert.equal((await read()).code, "REVOKED");
  assert.throws(() => page.grant(["a"]), { code: "PLUGIN_REVOKED" });
  await commands.invoke("configure_plugin", {
    input: { id: applicationId, enabled: true },
  });
  await control.rebind();
  assert.equal((await load()).serviceConnection, undefined);
  assert.deepEqual(await control.connect(host).call(request()), item);
});
