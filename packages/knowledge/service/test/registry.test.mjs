import { createTransportClient } from "@mewvis/knowledge-sdk/protocol";
import test from "node:test";
import { setup } from "./workspace.mjs";
import { readFile, readdir } from "node:fs/promises";
import assert from "node:assert/strict";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";
import {
  createKnowledgeService,
  createProviderRegistry,
  registry as defaults,
  defineProvider,
} from "@mewvis/knowledge-service";

const named = { provider: "team.catalog", config: {} };
const descriptor = {
  id: named.provider,
  name: "Team catalog",
  credentialField: "key",
  configSchema: {
    type: "object",
    additionalProperties: false,
    properties: {
      key: { type: "string", writeOnly: true, minLength: 1 },
      endpoint: { type: "string", format: "uri" },
      dataset: {
        type: "object",
        additionalProperties: false,
        properties: { id: { type: "integer" } },
      },
    },
  },
};
const http = {
  provider: "http-search",
  config: {
    endpoint: "http://127.0.0.1:9900/ask",
    serviceId: "faq-service",
    baseId: "faq",
    baseName: "FAQ",
    maxResults: 2,
  },
};
const query = { knowledgeBaseIds: ["faq"], query: "报销" };

test("registries snapshot valid, non-conflicting factories and are scoped to a deployment", async () => {
  const entry = {
    ...descriptor,
    create() {
      return defineKnowledgeProvider({
        serviceId: "one",
        handlers: {},
      });
    },
  };
  const registry = createProviderRegistry([entry]);
  assert.deepEqual(registry.ids, [named.provider]);
  assert(Object.isFrozen(registry.ids));
  assert(Object.isFrozen(registry.get(named.provider)));
  assert.equal(defaults.get(named.provider), undefined);
  assert.equal(registry.get("constructor"), undefined);
  for (const id of [
    "adapter",
    "custom",
    "UPPER",
    "x".repeat(65),
    "a..b",
    "__proto__",
    "@scope/pkg",
    "mewvis-v1",
    "",
    "../lib",
    "lib.js/other",
  ]) {
    assert.throws(() => createProviderRegistry([{ ...entry, id }]), {
      code: "INVALID_ARGUMENT",
    });
  }
  assert.throws(() => createProviderRegistry([{ id: "a" }]), {
    code: "INVALID_ARGUMENT",
  });
  assert.throws(() => defaults.with({ ...entry, id: http.provider }), {
    code: "CONFLICT",
  });
  assert.throws(() => createProviderRegistry([entry, entry]), {
    code: "CONFLICT",
  });
  entry.create = () => {
    throw Error("registration mutated");
  };
  const service = await createKnowledgeService(named, {
    registry,
  });
  try {
    assert.equal((await service.service.describe()).serviceId, "one");
    await assert.rejects(createKnowledgeService(named), {
      code: "NOT_SUPPORTED",
    });
  } finally {
    await service.close();
  }
});

test("one registration drives discovery, startup and connection without modifying the default registry", async (t) => {
  let opened = 0;
  const local = defaults.with(
    defineProvider({
      ...descriptor,
      allowBrowserConnections: true,
      create() {
        opened++;
        return defineKnowledgeProvider({ serviceId: "catalog", handlers: {} });
      },
    }),
  );
  const { knowledge } = await setup(t, { serviceOptions: { registry: local } });
  assert.deepEqual(
    (await knowledge.providers.list()).map((p) => p.id),
    local.ids,
  );
  assert.deepEqual(await knowledge.providers.get(named.provider), {
    id: named.provider,
    name: descriptor.name,
    configSchema: descriptor.configSchema,
  });
  assert.equal(opened, 0);
  const saved = await knowledge.connections.create({
    ...named,
    name: "catalog",
  });
  const connection = await knowledge.open(saved.id);
  t.after(() => connection.close());
  const service = await createKnowledgeService(named, { registry: local });
  t.after(() => service.close());
  assert.equal(opened, 1);
  assert.equal(
    (await connection.service.describe()).serviceId,
    (await service.service.describe()).serviceId,
  );
  assert.equal(opened, 2);
  assert.equal(defaults.get(named.provider), undefined);
  for (const bad of [
    { credentialField: "endpoint" },
    {
      configSchema: {
        ...descriptor.configSchema,
        properties: { credentialRef: { type: "string" } },
      },
    },
    {
      configSchema: {
        ...descriptor.configSchema,
        properties: {
          key: { type: "string", writeOnly: true, default: "secret" },
        },
      },
    },
  ]) {
    assert.throws(
      () => defaults.with({ ...descriptor, create: () => {}, ...bad }),
      { code: "INVALID_ARGUMENT" },
    );
  }
});

test("trusted configuration snapshots are reusable only within their original registry", async () => {
  const create = () =>
    defineKnowledgeProvider({ serviceId: "private", handlers: {} });
  const one = createProviderRegistry([
    {
      ...descriptor,
      create,
      parseDeployment: () => ({ privateKey: "resolved" }),
    },
  ]);
  const two = createProviderRegistry([{ ...descriptor, create }]);
  const parsed = one.parse(named);
  const service = await one.create(parsed);
  await service.close();
  await assert.rejects(two.create(parsed), { code: "INVALID_ARGUMENT" });
});

test("one factory per service receives isolated frozen data and only its own lazy credential", async (t) => {
  const contexts = [],
    credentials = [],
    closed = [];
  const registry = createProviderRegistry([
    {
      ...descriptor,
      async create(config, context) {
        const id = String(contexts.push({ config, context }));
        return defineKnowledgeProvider({
          serviceId: id,
          handlers: {
            "service.probe": async () => {
              await context.credential("other");
              return {
                status: "ready",
                checkedAt: new Date().toISOString(),
                checks: [{ name: "catalog", status: "ok" }],
              };
            },
          },
          async close() {
            closed.push(id);
          },
        });
      },
    },
  ]);
  const config = {
    ...named,
    config: { credentialRef: "user-key", dataset: { id: 7 } },
  };
  const options = {
    registry,
    async resolveCredential(ref) {
      credentials.push(ref);
      return "token";
    },
  };
  const first = await createKnowledgeService(config, options);
  t.after(() => first.close());
  const second = await createKnowledgeService(
    {
      ...named,
      config: { endpoint: http.config.endpoint, credentialRef: "second-key" },
    },
    options,
  );
  t.after(() => second.close());
  assert.deepEqual(credentials, []);
  config.config.dataset.id = 9;
  assert.equal(contexts[0].config.dataset.id, 7);
  assert(Object.isFrozen(contexts[0].config.dataset));
  assert.deepEqual(Object.keys(contexts[0].config), ["dataset"]);
  assert.equal(contexts[0].context.resolveCredential, undefined);
  assert.deepEqual(Object.keys(contexts[0].context).sort(), [
    "credential",
    "fetch",
    "transferOrigins",
  ]);
  assert.deepEqual(contexts[1].config, { endpoint: http.config.endpoint });
  await first.service.probe();
  await first.service.probe();
  await Promise.all([first.close(), first.close()]);
  await second.service.probe();
  assert.deepEqual(credentials, ["user-key", "user-key", "second-key"]);
  assert.deepEqual(closed, ["1"]);
  await second.close();
  assert.deepEqual(closed, ["1", "2"]);
});

test("initialization failures are sanitized, close invalid instances and never fall back", async () => {
  let closed = false;
  const withFactory = (create) => ({
    registry: createProviderRegistry([{ ...descriptor, create }]),
  });
  await assert.rejects(
    createKnowledgeService(
      named,
      withFactory(() => {
        throw Error("PRIVATE: driver failed");
      }),
    ),
    {
      code: "UNAVAILABLE",
      message: "Knowledge provider initialization failed",
    },
  );
  await assert.rejects(
    createKnowledgeService(
      named,
      withFactory(() => ({
        transport: { version: 1 },
        async close() {
          closed = true;
          throw Error("private");
        },
      })),
    ),
    { code: "INVALID_ARGUMENT" },
  );
  assert(closed);
  await assert.rejects(
    createKnowledgeService({
      ...http,
      config: { ...http.config, credentialRef: "secret" },
    }),
    { code: "UNAUTHENTICATED" },
  );
  const invalid = [
    { provider: "adapter", adapter: "http-search", options: http.config },
    ...[
      {},
      { ...http.config, token: "raw" },
      { ...http.config, maxResults: 0 },
      { ...http.config, fields: { query: "limit" } },
      { ...http.config, fields: { text: "title" } },
      { ...http.config, fields: { path: "/test" } },
      { ...http.config, baseId: "" },
    ].map((config) => ({ ...http, config })),
  ];
  for (const config of invalid)
    await assert.rejects(createKnowledgeService(config), {
      code: "INVALID_ARGUMENT",
    });
});

test("HTTP search supports custom keys, credential rotation and result projection behind normal grants", async (t) => {
  const calls = [];
  let token = "one";
  const service = await createKnowledgeService(
    {
      ...http,
      config: {
        credentialRef: "faq-token",
        ...http.config,
        fields: {
          query: "question",
          limit: "k",
          hits: "items",
          title: "name",
          text: "excerpt",
        },
      },
    },
    {
      resolveCredential: (ref) => {
        assert.equal(ref, "faq-token");
        return token;
      },
      fetch: async (url, request) => {
        calls.push({ url, request });
        if (request.method === "HEAD")
          return new Response(null, { status: 405 });
        return Response.json({
          items: [
            { name: "手册", excerpt: "7 天内", raw: "private" },
            { name: "other", excerpt: "extra" },
          ],
        });
      },
    },
  );
  t.after(() => service.close());
  assert.equal((await service.service.probe()).status, "degraded");
  token = "two";
  const client = createTransportClient(
    service.createTransport({
      subjectId: "reader",
      knowledgeBaseIds: ["faq"],
      methods: ["search", "bases.list"],
    }),
  );
  const base = (await client.bases.list()).items[0];
  assert.deepEqual(base.capabilities.methods, ["bases.list", "search"]);
  await assert.rejects(
    client.search({ ...query, knowledgeBaseIds: ["private"] }),
    { code: "PERMISSION_DENIED" },
  );
  await assert.rejects(client.search({ ...query, limit: 3 }), {
    code: "INVALID_ARGUMENT",
  });
  await assert.rejects(service.documents.list({ knowledgeBaseId: "faq" }), {
    code: "NOT_SUPPORTED",
  });
  assert.equal(calls.length, 1);
  const result = await client.search({ ...query, limit: 1 });
  assert.deepEqual(result.hits, [
    { id: "hit-0", knowledgeBaseId: "faq", title: "手册", text: "7 天内" },
  ]);
  assert.equal(calls.length, 2);
  assert.equal(calls[0].request.headers.authorization, "Bearer one");
  const { url, request } = calls[1];
  assert.equal(url, http.config.endpoint);
  assert.deepEqual(JSON.parse(request.body), { question: "报销", k: 1 });
  assert.equal(request.headers.authorization, "Bearer two");
  assert.equal(request.redirect, "error");
  assert.equal(request.credentials, "omit");
  assert(request.signal instanceof AbortSignal);
  assert(
    !JSON.stringify(await service.service.describe()).includes("faq-token"),
  );
});

test("HTTP search rejects malformed answers, failed credentials and timeouts without exposing upstream bodies", async (t) => {
  let response,
    requests = 0;
  let failCredential = true;
  const service = await createKnowledgeService(
    {
      ...http,
      config: { credentialRef: "faq-token", ...http.config, timeoutMs: 50 },
    },
    {
      resolveCredential() {
        if (failCredential) throw Error("PRIVATE");
        return "valid";
      },
      async fetch(_, init) {
        requests++;
        if (response) return response;
        return new Promise((_, reject) =>
          init.signal.addEventListener(
            "abort",
            () => reject(Error("PRIVATE")),
            { once: true },
          ),
        );
      },
    },
  );
  t.after(() => service.close());
  await assert.rejects(service.search(query), {
    code: "UNAUTHENTICATED",
    message: "Knowledge provider credential is unavailable",
  });
  assert.equal(requests, 0);
  failCredential = false;
  for (const [value, code] of [
    [new Response("PRIVATE", { status: 401 }), "UNAUTHENTICATED"],
    [new Response("PRIVATE", { status: 429 }), "RATE_LIMITED"],
    [new Response("PRIVATE"), "INVALID_RESPONSE"],
    [Response.json({ hits: [{ body: "PRIVATE" }] }), "INVALID_RESPONSE"],
    [Response.json({ error: "PRIVATE" }), "INVALID_RESPONSE"],
    [undefined, "TIMEOUT"],
  ]) {
    response = value;
    await assert.rejects(
      service.search(query, { timeoutMs: 2000 }),
      (e) => e.code === code && !e.message.includes("PRIVATE"),
    );
  }
});

test("only the registry imports the built-in implementation, including in emitted declarations", async () => {
  const manifest = JSON.parse(
    await readFile(new URL("../package.json", import.meta.url), "utf8"),
  );
  assert.doesNotMatch(JSON.stringify(manifest.exports), /providers\/builtin/);
  const dist = new URL("../dist/", import.meta.url);
  for (const path of await readdir(dist, { recursive: true })) {
    const name = path.replaceAll("\\", "/");
    if (
      name.startsWith("providers/builtin/") ||
      name === "providers/registry.js" ||
      !name.match(/\.(js|d\.ts)$/)
    )
      continue;
    const code = await readFile(new URL(name, dist), "utf8");
    assert.doesNotMatch(code, /["'](?:[^"']*\/)?builtin(?:\/|["'])/, name);
  }
});
