import {
  createTransportClient,
  createKnowledgeHttpTransport,
} from "@mewvis/knowledge-sdk/protocol";
import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { startTestServer } from "./server.mjs";

test("complete web mode, headless mode and restart share caller-owned persistent data", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-app-"));
  const configuration = {
    provider: "builtin",
    config: { directory },
  };
  let app;
  t.after(async () => {
    await app?.close();
    await rm(directory, { recursive: true, force: true });
  });
  app = await startTestServer({ configuration, port: 0 });
  const html = await fetch(app.server.url);
  assert.equal(html.status, 200);
  assert.match(await html.text(), /Mewvis 知识库/);
  const base = await app.service.bases.create({ name: "保留的知识库" });
  await Promise.all([app.close(), app.close()]);
  app = await startTestServer({ configuration, port: 0, web: false });
  assert.equal((await fetch(app.server.url)).status, 404);
  const client = createTransportClient(
    createKnowledgeHttpTransport({ endpoint: app.server.rpcEndpoint }),
  );
  assert.equal(
    (await client.bases.get({ knowledgeBaseId: base.id })).name,
    "保留的知识库",
  );
});

test("token is required for non-loopback binding and verified for RPC", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-app-token-"));
  const configuration = {
    provider: "builtin",
    config: { directory },
  };
  await assert.rejects(
    startTestServer({ configuration, host: "0.0.0.0", port: 0 }),
    { code: "INVALID_ARGUMENT" },
  );
  const app = await startTestServer({
    configuration,
    port: 0,
    web: false,
    token: "fixture-token",
  });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  for (const token of [undefined, "wrong", "fixture-token"]) {
    const client = createTransportClient(
      createKnowledgeHttpTransport({
        endpoint: app.server.rpcEndpoint,
        headers: token ? { authorization: `Bearer ${token}` } : {},
      }),
    );
    if (token === "fixture-token")
      assert.equal((await client.service.describe()).protocolVersion, 2);
    else
      await assert.rejects(client.service.describe(), {
        code: "UNAUTHENTICATED",
      });
  }
});

test("CLI explains explicit storage, rejects ambiguous flags and invalid ports", async () => {
  const run = promisify(execFile);
  const cli = new URL("../dist/standalone/cli.js", import.meta.url).pathname;
  assert.match(
    (await run(process.execPath, [cli, "--help"])).stdout,
    /--headless/,
  );
  for (const args of [
    ["--demo"],
    ["--data", "/tmp/unused", "--config", "unused.json"],
    ["--data", "/tmp/unused", "--port", "wrong"],
  ])
    await assert.rejects(
      run(process.execPath, [cli, ...args]),
      (error) => error.code === 1 && !error.stderr.includes("at file:"),
    );
});

test("CLI lists registered providers and rejects unknown names or bad JSON before listening", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "knowledge-config-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = join(root, "service.json");
  const run = promisify(execFile);
  const cli = new URL("../dist/standalone/cli.js", import.meta.url).pathname;
  const { registry } = await import("@mewvis/knowledge-service");
  const { stdout } = await run(process.execPath, [cli, "--list-providers"]);
  assert.deepEqual(stdout.trim().split("\n"), registry.ids);
  await assert.rejects(run(process.execPath, [cli, "--list-adapters"]));
  for (const [config, error] of [
    ['{"private":"SECRET","field":', /JSON/],
    [
      JSON.stringify({
        provider: "not-installed",
        config: { api: "SECRET" },
      }),
      /not registered/,
    ],
    [
      JSON.stringify({
        provider: "http-search",
        config: { serviceId: "SECRET" },
      }),
      /endpoint/,
    ],
  ]) {
    await writeFile(file, config);
    await assert.rejects(
      run(
        process.execPath,
        [
          cli,
          "--config-dir",
          root,
          "--config",
          file,
          "--headless",
          "--port",
          "0",
        ],
        { timeout: 5000 },
      ),
      (err) =>
        err.code === 1 &&
        error.test(err.stderr) &&
        !err.stderr.includes("SECRET"),
    );
  }
});

test("default SDK can access a standard protected service directly with no page", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-direct-"));
  const app = await startTestServer({
    configuration: {
      provider: "builtin",
      config: { directory },
    },
    web: false,
    port: 0,
    token: "private",
  });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  const knowledge = await Knowledge.connect({
    endpoint: app.server.url,
    token: "private",
  });
  const [profile] = await knowledge.connections.list();
  assert.equal(profile.readOnly, true);
  assert.equal(knowledge.canManage, false);
  const kb = await knowledge.open(profile.id);
  try {
    assert.equal((await kb.service.probe()).status, "ready");
    const { id: knowledgeBaseId } = await kb.bases.create({ name: "Team" });
    const file = new File(["hello"], "file.txt", { type: "text/plain" });
    await assert.rejects(
      kb.documents.upload({
        knowledgeBaseId,
        files: [file],
        duplicatePolicy: "unknown",
      }),
      { code: "INVALID_ARGUMENT" },
    );
    assert.equal(
      (await kb.attachments.list({ knowledgeBaseId })).items.length,
      0,
    );
    const { id: attachmentId } = await kb.attachments.upload({
      knowledgeBaseId,
      file,
    });
    const { bytes } = await kb.attachments.download({
      knowledgeBaseId,
      attachmentId,
    });
    assert.equal(new TextDecoder().decode(bytes), "hello");
  } finally {
    await knowledge.close();
  }
});
