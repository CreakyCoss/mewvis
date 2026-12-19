import test from "node:test";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { createKnowledgeHttpServer } from "../dist/server/index.js";
import { setup } from "./workspace.mjs";

const origin = "http://127.0.0.1:1420";
const frame = "https://viewer.example";
const preflight = (url, method, headers, source = origin) =>
  fetch(url, {
    method: "OPTIONS",
    headers: {
      origin: source,
      "Access-Control-Request-Method": method,
      "Access-Control-Request-Headers": headers,
    },
  });

test("only explicit SDK origins may preflight supported methods, headers and routes", async (t) => {
  for (const value of [
    "null",
    "*",
    "https://*.example",
    "http://user@localhost",
    origin + "/path",
    origin + "?x=1",
  ]) {
    await assert.rejects(
      createKnowledgeHttpServer({
        port: 0,
        clientOrigins: [value],
        resolveTransport: () => null,
      }),
      { code: "INVALID_ARGUMENT" },
    );
  }
  let calls = 0;
  const server = await createKnowledgeHttpServer({
    port: 0,
    frameOrigins: [frame],
    clientOrigins: [origin, "tauri://localhost"],
    resolveTransport() {
      calls++;
      return null;
    },
  });
  t.after(() => server.close());
  const rpc = server.rpcEndpoint;
  for (const [path, method] of [
    ["", "POST"],
    ["/connections", "POST"],
    ["/files", "PUT"],
    ["/files", "GET"],
  ]) {
    const res = await preflight(
      rpc + path,
      method,
      "Authorization, Content-Type, X-Knowledge-Connection, X-Knowledge-Transfer",
    );
    assert.equal(res.status, 204);
    assert.equal(res.headers.get("access-control-allow-origin"), origin);
    assert.ok(res.headers.get("access-control-allow-methods").includes(method));
    assert.equal(res.headers.has("access-control-allow-credentials"), false);
    assert.match(res.headers.get("vary"), /Origin/);
  }
  assert.equal(
    (await preflight(rpc, "POST", "Content-Type", "tauri://localhost")).status,
    204,
  );
  for (const args of [
    [rpc, "GET", "Content-Type"],
    [rpc, "POST", "X-Knowledge-Forwarded"],
    [rpc + "/files", "POST", "Authorization"],
    [server.url + "/healthz", "GET", ""],
    [rpc, "POST", "Content-Type", frame],
    [rpc, "POST", "Content-Type", "null"],
    [rpc, "POST", "Content-Type", origin + "1"],
  ]) {
    const res = await preflight(...args);
    assert.equal(res.status, 403);
    assert.equal(res.headers.has("access-control-allow-origin"), false);
  }
  assert.equal(calls, 0);
});

test("browser SDK authenticates management, RPC and attachment requests directly", async (t) => {
  const { root, endpoint } = await setup(t, {
    clientOrigins: [origin],
    token: "private",
  });
  const browser = (token) =>
    Knowledge.connect({
      endpoint,
      token,
      async fetch(url, init) {
        const headers = new Headers(init.headers);
        headers.set("origin", origin);
        const res = await fetch(url, { ...init, headers });
        assert.equal(res.headers.get("access-control-allow-origin"), origin);
        assert.equal(init.credentials, "omit");
        return res;
      },
    });
  await assert.rejects(browser("invalid"), { code: "UNAUTHENTICATED" });
  const knowledge = await browser("private");
  t.after(() => knowledge.close());
  const directory = join(root, "docs");
  await mkdir(directory);
  const connection = await knowledge.connections.create({
    provider: "builtin",
    name: "Book",
    config: { directory },
  });
  const kb = await knowledge.open(connection.id);
  const { id: knowledgeBaseId } = await kb.bases.create({ name: "test" });
  const file = new File(["browser upload"], "book.txt", { type: "text/plain" });
  const { id: attachmentId } = await kb.attachments.upload({
    knowledgeBaseId,
    file,
  });
  const { bytes } = await kb.attachments.download({
    knowledgeBaseId,
    attachmentId,
  });
  assert.equal(new TextDecoder().decode(bytes), "browser upload");
  assert.equal((await knowledge.bases.list()).items[0].id, knowledgeBaseId);
});
