import assert from "node:assert/strict";
import test from "node:test";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { setup } from "./workspace.mjs";
import { rm, readdir, readFile, mkdir, symlink } from "node:fs/promises";
import { join } from "node:path";
import { waitJob } from "./helpers.mjs";

test("no data directory is created on startup, validation or save, and removing the connection preserves all assets", async (t) => {
  const { root, knowledge: k, start, close } = await setup(t);
  assert.deepEqual(await k.connections.list(), []);
  assert.deepEqual((await k.providers.list()).map((p) => p.id).sort(), [
    "builtin",
    "http-search",
    "mewvis",
    "mock",
    "weknora",
  ]);
  const directory = join(root, "docs");
  const input = { provider: "builtin", name: "Local", config: { directory } };
  for (const path of [directory, ".", "/"]) {
    await assert.rejects(
      k.connections.create({ ...input, config: { directory: path } }),
      { code: "INVALID_ARGUMENT" },
    );
  }
  assert.deepEqual(await readdir(root), ["config"]);
  await mkdir(directory);
  await symlink(root, join(directory, "originals"));
  await assert.rejects(k.connections.test(input), { code: "INVALID_ARGUMENT" });
  await rm(join(directory, "originals"));
  assert.equal((await k.connections.test(input)).status, "ready");
  const saved = await k.connections.create(input);
  assert.deepEqual(await readdir(directory), []);
  const kb = await k.open(saved.id);
  const { id: knowledgeBaseId } = await kb.bases.create({ name: "Research" });
  const target = { connectionId: saved.id, knowledgeBaseId };
  const job = await k.documents.upload({
    ...target,
    files: [new File(["orchid research"], "notes.txt", { type: "text/plain" })],
  });
  assert.equal((await waitJob(kb, job)).state, "succeeded");
  await close();
  const { knowledge: next } = await start();
  assert.deepEqual(await next.connections.get(saved.id), saved);
  const {
    items: [base],
  } = await next.bases.list({ connectionId: saved.id });
  assert.equal(base.connectionId, saved.id);
  assert.equal(base.id, knowledgeBaseId);
  assert.ok(base.capabilities);
  assert.equal(
    (await next.search({ targets: [target], query: "orchid" }))[0].result.hits
      .length,
    1,
  );
  await next.connections.remove(saved.id);
  await assert.rejects(next.connections.get(saved.id), { code: "NOT_FOUND" });
  assert.ok((await readdir(directory)).includes("knowledge.sqlite"));
});
test("separate listeners share settings, preserve distinct connection IDs and close independently", async (t) => {
  const a = await setup(t);
  const b = await a.start();
  assert.notEqual(a.endpoint, b.endpoint);
  const input = { name: "One", provider: "mock", config: {} };
  const first = await a.knowledge.connections.create(input);
  const second = await b.knowledge.connections.create({
    ...input,
    name: "Two",
  });
  const bases = await a.knowledge.bases.list();
  assert.deepEqual(
    bases.items.map((b) => b.connectionId),
    [first.id, second.id],
  );
  assert.equal(bases.items[0].id, bases.items[1].id);
  await a.close();
  await b.knowledge.connections.update(second.id, {
    ...input,
    name: "Changed",
  });
  assert.equal((await b.knowledge.connections.get(second.id)).name, "Changed");
});
test("authentication, write-only credentials, redaction and endpoint change protection", async (t) => {
  const {
    knowledge: k,
    endpoint,
    configDirectory,
  } = await setup(t, { token: "local-only" });
  await assert.rejects(Knowledge.connect({ endpoint }), {
    code: "UNAUTHENTICATED",
  });
  const config = {
    endpoint: "https://example.com/search",
    serviceId: "one",
    baseId: "kb",
    baseName: "Team",
  };
  const input = { name: "Remote", provider: "http-search", config };
  await assert.rejects(
    k.connections.create({
      ...input,
      config: { ...config, credentialRef: "SOME_VAR" },
    }),
  );
  const apiKey = "secret-that-must-not-leak";
  const saved = await k.connections.create({
    ...input,
    config: { ...config, apiKey },
  });
  assert.deepEqual(saved.configuredSecrets, ["apiKey"]);
  assert.equal(saved.config.apiKey, undefined);
  assert.ok(!JSON.stringify(await k.connections.list()).includes(apiKey));
  assert.ok(
    !(await readFile(join(configDirectory, "config.db"))).includes(apiKey),
  );
  assert.deepEqual(
    (await k.connections.update(saved.id, input)).configuredSecrets,
    ["apiKey"],
  );
  await assert.rejects(
    k.connections.test(
      { ...input, config: { ...config, endpoint: "https://example.org" } },
      saved.id,
    ),
    { code: "INVALID_ARGUMENT" },
  );
});

test("two ports never open the same builtin SQLite directory for writing at once", async (t) => {
  const a = await setup(t);
  const b = await a.start();
  const directory = join(a.root, "owned");
  await mkdir(directory);
  const { id } = await a.knowledge.connections.create({
    name: "Private",
    provider: "builtin",
    config: { directory, files: false },
  });
  const owned = await a.knowledge.open(id);
  const base = await owned.bases.create({ name: "Notes" });
  const shared = await b.knowledge.connections.create({
    name: "Read only",
    provider: "mock",
    config: {},
  });
  const partial = await b.knowledge.bases.list();
  assert.deepEqual(partial.unavailable, [
    { connectionId: id, code: "CONFLICT" },
  ]);
  assert.equal(partial.items[0].connectionId, shared.id);
  await a.close();
  const list = await b.knowledge.bases.list({ connectionId: id });
  assert.equal(list.items[0].id, base.id);
});

test("change and removal by a second process release stale builtin instances", async (t) => {
  const a = await setup(t);
  const b = await a.start();
  const directory = join(a.root, "lease");
  await mkdir(directory);
  const input = {
    name: "Local",
    provider: "builtin",
    config: { directory, files: false },
  };
  const { id } = await a.knowledge.connections.create(input);
  await a.knowledge.bases.list({ connectionId: id });
  await b.knowledge.connections.remove(id);
  const next = await b.knowledge.connections.create(input);
  const deadline = Date.now() + 5000;
  for (;;) {
    try {
      await b.knowledge.bases.list({ connectionId: next.id });
      break;
    } catch (e) {
      if (e.code !== "CONFLICT" || Date.now() > deadline) throw e;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
});

test("search on a selected connection sends a single v2 RPC and never sends provider configuration", async (t) => {
  const { knowledge, endpoint } = await setup(t);
  const profile = await knowledge.connections.create({
    name: "Handbook",
    provider: "mock",
    config: {},
  });
  const requests = [];
  const session = await Knowledge.connect({
    endpoint,
    async fetch(url, init) {
      requests.push({
        url,
        method: init.method,
        connection: new Headers(init.headers).get("x-knowledge-connection"),
        body: JSON.parse(init.body),
      });
      return fetch(url, init);
    },
  });
  t.after(() => session.close());
  assert.equal(
    (await session.providers.get(profile.provider)).id,
    profile.provider,
  );
  assert.deepEqual(
    requests.map((r) => r.body),
    [{ action: "info" }],
  );
  const [stored] = await session.connections.list();
  const kb = await session.open(stored.id);
  assert.deepEqual(
    requests.map((r) => r.body.action),
    ["info", "list", "get"],
  );
  const [base] = (await kb.bases.list()).items;
  const params = { knowledgeBaseIds: [base.id], query: "出差报销" };
  requests.length = 0;
  const result = await kb.search(params);
  assert.ok(result.hits.length > 0);
  assert.deepEqual(requests, [
    {
      url: endpoint + "/api/knowledge",
      method: "POST",
      connection: profile.id,
      body: { version: 2, method: "search", params },
    },
  ]);
  await Promise.all([kb.close(), kb.close()]);
  await assert.rejects(kb.search(params), { code: "UNAVAILABLE" });
});

test("directory selection is explicit, cancellable and independent from saving a profile", async (t) => {
  let calls = 0;
  const { knowledge, root } = await setup(t, {
    directoryPicker: async (signal) => {
      signal.throwIfAborted();
      return ++calls === 1 ? root : null;
    },
  });
  assert.equal(knowledge.system.canSelectDirectory, true);
  assert.equal(
    (await knowledge.providers.get("builtin")).configSchema.properties.directory
      .format,
    "directory",
  );
  assert.equal(calls, 0);
  assert.equal(await knowledge.system.selectDirectory(), root);
  assert.equal(await knowledge.system.selectDirectory(), null);
  assert.deepEqual(await knowledge.connections.list(), []);
  assert.deepEqual(await readdir(root), ["config"]);
});

test("disabled and restricted deployments cannot invoke directory selection", async (t) => {
  for (const options of [
    { directoryPicker: false },
    {
      access: { subjectId: "reader" },
      configuration: { provider: "mock", config: {} },
      directoryPicker: () => assert.fail("unexpected picker"),
    },
  ]) {
    const { knowledge, endpoint } = await setup(t, options);
    assert.equal(knowledge.system.canSelectDirectory, false);
    await assert.rejects(knowledge.system.selectDirectory(), {
      code: "NOT_SUPPORTED",
    });
    const response = await fetch(endpoint + "/api/knowledge/connections", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "selectDirectory" }),
    });
    assert.equal(
      (await response.json()).error.code,
      options.access ? "PERMISSION_DENIED" : "NOT_SUPPORTED",
    );
  }
});

test("one local picker at a time, no client-supplied arguments, and no picker error details", async (t) => {
  const entered = Promise.withResolvers();
  const picked = Promise.withResolvers();
  let calls = 0;
  const { knowledge, endpoint, root } = await setup(t, {
    directoryPicker: async () => {
      if (++calls === 1) {
        entered.resolve();
        return picked.promise;
      }
      if (calls === 2) throw new Error("private OS diagnostic");
      return null;
    },
  });
  const badRequest = await fetch(endpoint + "/api/knowledge/connections", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action: "selectDirectory",
      config: { directory: root },
    }),
  });
  assert.equal((await badRequest.json()).error.code, "INVALID_ARGUMENT");
  assert.equal(calls, 0);
  const first = knowledge.system.selectDirectory();
  await entered.promise;
  try {
    await assert.rejects(knowledge.system.selectDirectory(), {
      code: "CONFLICT",
    });
  } finally {
    picked.resolve(root);
  }
  assert.equal(await first, root);
  await assert.rejects(
    knowledge.system.selectDirectory(),
    (e) =>
      e.code === "UNAVAILABLE" && !e.message.includes("private OS diagnostic"),
  );
  assert.equal(await knowledge.system.selectDirectory(), null);
});
