import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dist/server.js";
import { token } from "../support/helpers.mjs";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { fork } from "node:child_process";
import { once } from "node:events";

const fixture = fileURLToPath(
  new URL("../support/fixtures/runtime.mjs", import.meta.url),
);

async function setup(t) {
  const root = await mkdtemp(join(tmpdir(), "mewvis-server-settings-"));
  const options = {
    token,
    port: 0,
    runtime: { cliPath: fixture, dataDir: root },
  };
  let server = await startServer(options);
  t.after(async () => {
    await server.close();
    await rm(root, { recursive: true, force: true });
  });
  return {
    root,
    get server() {
      return server;
    },
    async restart() {
      await server.close();
      server = await startServer(options);
    },
    async invoke(name, args = {}, status = 200) {
      const response = await fetch(`${server.url}/api/commands/${name}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: JSON.stringify(args),
      });
      const body = await response.json();
      assert.equal(response.status, status, JSON.stringify(body));
      return body;
    },
  };
}

test("managed knowledge owns a separate listener, persists settings and leaves the standalone process alive", async (t) => {
  const s = await setup(t);
  const status = () => s.invoke("get_knowledge_service");
  const save = (enabled, port, code) =>
    s.invoke("save_knowledge_service", { input: { enabled, port } }, code);
  assert.deepEqual(await status(), { enabled: false, port: 0, running: false });
  await assert.rejects(stat(join(s.root, "knowledge")), { code: "ENOENT" });
  await save(true, 65536, 400);
  const standalone = fork(
    new URL(import.meta.resolve("@mewvis/knowledge-app/cli")),
    ["--port", "0", "--config-dir", join(s.root, "standalone")],
    { execArgv: [], silent: true },
  );
  const exited = once(standalone, "exit");
  t.after(async () => {
    if (standalone.connected) standalone.send("knowledge-close");
    await exited;
  });
  const [{ url }] = await once(standalone, "message", {
    signal: AbortSignal.timeout(8000),
  });
  const port = Number(new URL(url).port);
  const busy = await save(true, port);
  assert.equal(busy.running, false);
  assert.match(busy.error, /占用/);
  assert.equal((await fetch(url)).status, 200);
  const started = await save(true, 0);
  assert.equal(started.running, true, JSON.stringify(started));
  assert.notEqual(started.url, url);
  const page = await fetch(started.url);
  assert.equal(page.status, 200);
  assert.ok(
    page.headers
      .get("content-security-policy")
      .includes("frame-ancestors " + s.server.url),
  );
  assert.equal(
    (
      await fetch(started.url + "/api/knowledge/connections", {
        method: "POST",
        headers: { "content-type": "application/json", origin: s.server.url },
        body: JSON.stringify({ action: "list" }),
      })
    ).status,
    403,
  );
  const client = await Knowledge.connect({
    endpoint: started.url,
    token: process.env.KNOWLEDGE_API_TOKEN,
  });
  const profile = await client.connections.create({
    provider: "mock",
    name: "Example",
    config: {},
  });
  await client.close();
  const { items } = await s.invoke("list_knowledge_service_bases");
  assert.equal(items[0].connectionId, profile.id);
  assert.equal(items[0].connectionName, "Example");
  const fixed = Number(new URL(started.url).port);
  assert.equal((await save(true, fixed)).url, started.url);
  await s.restart();
  assert.equal((await status()).url, started.url);
  assert.equal(
    (await s.invoke("list_knowledge_service_bases")).items[0].connectionId,
    profile.id,
  );
  await s.server.close();
  await assert.rejects(fetch(started.url));
  assert.equal((await fetch(url)).status, 200);
  await s.restart();
  assert.equal((await save(false, fixed)).running, false);
  await assert.rejects(fetch(started.url));
  assert.equal((await fetch(url)).status, 200);
  // A lost parent IPC channel must also release the port, even without a shutdown message.
  standalone.disconnect();
  const fallback = setTimeout(() => standalone.kill("SIGKILL"), 5000);
  try {
    const [code] = await exited;
    assert.equal(code, 0);
    await assert.rejects(fetch(url));
  } finally {
    clearTimeout(fallback);
  }
});
