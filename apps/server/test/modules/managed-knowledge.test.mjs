import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { startServer } from "../../dist/server.js";
import { token } from "../support/helpers.mjs";
import { testPort } from "../support/port.mjs";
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
    status() {
      return this.invoke("get_knowledge_service_status");
    },
    save(input, code) {
      return this.invoke("save_knowledge_service_settings", { input }, code);
    },
    control(action, code) {
      return this.invoke(action + "_knowledge_service", {}, code);
    },
    connection({ sessionId }, code) {
      return this.invoke(
        "get_knowledge_service_connection",
        { sessionId },
        code,
      );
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

function browserClient(connection, origin) {
  return Knowledge.connect({
    ...connection,
    fetch(url, init) {
      const headers = new Headers(init.headers);
      headers.set("origin", origin);
      return fetch(url, { ...init, headers });
    },
  });
}

const managed = (port, autoStart = false) => ({
  mode: "managed",
  port,
  autoStart,
});

test("new and previously automatic managed connections default to a fixed port", async (t) => {
  const s = await setup(t);
  assert.deepEqual(await s.status(), {
    defaultManagedPort: 4318,
    settings: { mode: "disabled" },
    running: false,
  });
  await s.control("start", 409);
  await s.save({ enabled: true, port: 0 }, 400);
  await s.save(managed(-1), 400);
  await s.save(managed(65536), 400);
  assert.deepEqual((await s.save(managed())).settings, managed(4318));
  assert.deepEqual((await s.save(managed(0))).settings, managed(4318));

  await s.server.close();
  const db = new DatabaseSync(join(s.root, "config.db"));
  try {
    db.prepare(
      "UPDATE knowledge_service_settings SET value_json=? WHERE key='knowledgeClient'",
    ).run(JSON.stringify(managed(0)));
  } finally {
    db.close();
  }
  await s.restart();
  assert.deepEqual((await s.status()).settings, managed(4318));
});

test("manual controls, auto-start and SDK sessions are independent even at a fixed port", async (t) => {
  const s = await setup(t);
  const port = await testPort();
  await s.save(managed(port, true));
  assert.equal((await s.status()).running, false);
  await assert.rejects(stat(join(s.root, "knowledge")), { code: "ENOENT" });
  const started = await s.control("start");
  assert.equal(started.running, true, JSON.stringify(started));
  assert.equal(Number(new URL(started.url).port), port);
  assert.equal((await s.control("start")).sessionId, started.sessionId);
  const page = await fetch(started.url);
  assert.equal(page.status, 200);
  assert.ok(
    page.headers
      .get("content-security-policy")
      .includes("frame-ancestors 'none'"),
  );
  const connection = await s.connection(started);
  assert.ok(connection.token);
  assert.notEqual(connection.token, token);
  assert.ok(!JSON.stringify(started).includes(connection.token));
  await assert.rejects(browserClient({ endpoint: started.url }, s.server.url), {
    code: "UNAUTHENTICATED",
  });
  await assert.rejects(browserClient(connection, "https://untrusted.example"), {
    code: "PERMISSION_DENIED",
  });
  const client = await browserClient(connection, s.server.url);
  assert.equal(client.web, "standalone");
  const profile = await client.connections.create({
    provider: "http-search",
    name: "Handbook",
    config: {
      endpoint: "https://search.example.org/query",
      serviceId: "team",
      baseId: "guide",
      baseName: "Guide",
    },
  });
  assert.equal((await client.bases.list()).items[0].connectionId, profile.id);
  await client.close();
  await s.invoke("list_knowledge_service_bases", {}, 404);
  const fixed = await s.save(managed(port));
  assert.equal(fixed.sessionId, started.sessionId);
  assert.equal(fixed.url, started.url);
  const restarted = await s.control("restart");
  assert.equal(restarted.url, fixed.url);
  assert.notEqual(restarted.sessionId, fixed.sessionId);
  await s.connection(fixed, 409);
  await assert.rejects(browserClient(connection, s.server.url), {
    code: "UNAUTHENTICATED",
  });
  await s.restart();
  assert.equal((await s.status()).running, false);
  await assert.rejects(fetch(started.url));
  assert.equal((await s.save(managed(port, true))).running, false);
  await s.restart();
  const auto = await s.status();
  assert.equal(auto.url, started.url);
  const next = await browserClient(await s.connection(auto), s.server.url);
  assert.equal((await next.bases.list()).items[0].connectionId, profile.id);
  await next.close();
  const stopped = await s.control("stop");
  assert.equal(stopped.settings.autoStart, true);
  assert.equal(stopped.running, false);
  await assert.rejects(fetch(auto.url));
  await s.restart();
  assert.equal((await s.status()).running, true);
  await s.save({ mode: "disabled" });
  await assert.rejects(fetch(auto.url));
});

test("an existing service is never owned and a saved credential cannot follow a changed endpoint", async (t) => {
  const s = await setup(t);
  const standalone = fork(
    new URL(import.meta.resolve("@mewvis/knowledge-app/cli")),
    [
      "--port",
      "0",
      "--config-dir",
      join(s.root, "standalone"),
      "--client-origin",
      s.server.url,
    ],
    {
      env: { ...process.env, KNOWLEDGE_API_TOKEN: "external-secret" },
      execArgv: [],
      silent: true,
    },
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
  await s.save(managed(port));
  const busy = await s.control("start");
  assert.equal(busy.running, false);
  assert.ok(busy.error.includes(`端口 ${port} 已被占用`));
  assert.equal(busy.url, undefined);
  assert.equal((await fetch(url)).status, 200);
  await s.save(managed(await testPort()));
  const local = await s.control("start");
  assert.equal(local.running, true);
  assert.notEqual(local.url, url);
  const external = { mode: "external", endpoint: url };
  for (const endpoint of [
    "file:///tmp",
    "http://user@example.org",
    url + "?token=secret",
    url + "/admin",
  ]) {
    await s.save({ ...external, endpoint }, 400);
  }
  await s.save({ ...external, token: "a\nb" }, 400);
  assert.equal((await s.status()).sessionId, local.sessionId);
  const selected = await s.save({ ...external, token: "external-secret" });
  await assert.rejects(fetch(local.url));
  assert.deepEqual(selected.settings, { ...external, hasToken: true });
  assert.equal(selected.running, false);
  assert.ok(!JSON.stringify(selected).includes("external-secret"));
  await s.control("stop", 409);
  await s.control("restart", 409);
  const workspace = await browserClient(
    await s.connection(selected),
    s.server.url,
  );
  assert.equal(workspace.web, "standalone");
  assert.equal((await workspace.connections.list()).length, 0);
  await workspace.close();
  await s.restart();
  const saved = await s.status();
  assert.equal((await s.connection(saved)).token, "external-secret");
  assert.equal(
    (await readFile(join(s.root, "config.db"))).includes("external-secret"),
    false,
  );
  assert.equal(
    (await s.connection(await s.save(external))).token,
    "external-secret",
  );
  const changed = await s.save({
    mode: "external",
    endpoint: "https://other.example",
  });
  assert.equal(changed.settings.hasToken, false);
  assert.equal((await s.connection(changed)).token, undefined);
  await s.connection(saved, 409);
  await s.save({ ...external, token: "external-secret" });
  assert.equal(
    (await s.save({ ...external, token: "" })).settings.hasToken,
    false,
  );
  await s.server.close();
  assert.equal((await fetch(url)).status, 200);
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
