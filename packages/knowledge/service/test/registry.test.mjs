import test from "node:test";
import assert from "node:assert/strict";
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";
import {
  createKnowledgeService,
  createKnowledgeAdapterRegistry,
  defaultKnowledgeAdapterRegistry,
} from "@mewvis/knowledge-service";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";

const named = { provider: "adapter", adapter: "team.catalog" };
const http = {
  provider: "adapter",
  adapter: "http-search",
  endpoint: "http://127.0.0.1:9900/ask",
  options: {
    serviceId: "faq-service",
    baseId: "faq",
    baseName: "FAQ",
    maxResults: 2,
  },
};
const query = { knowledgeBaseIds: ["faq"], query: "报销" };

test("registries snapshot valid, non-conflicting factories and are scoped to a deployment", async () => {
  const entry = {
    id: named.adapter,
    create() {
      return defineKnowledgeProvider({
        serviceId: "one",
        handlers: {},
      });
    },
  };
  const registry = createKnowledgeAdapterRegistry([entry]);
  assert.deepEqual(registry.ids, ["http-search", "weknora", named.adapter]);
  assert(Object.isFrozen(registry.ids));
  assert(Object.isFrozen(registry.get(named.adapter)));
  assert.equal(defaultKnowledgeAdapterRegistry.get(named.adapter), undefined);
  assert.equal(registry.get("constructor"), undefined);
  for (const id of [
    "builtin",
    "mock",
    "custom",
    "mewvis",
    "mewvis-v1",
    "",
    "../lib",
    "lib.js/other",
  ]) {
    assert.throws(() => createKnowledgeAdapterRegistry([{ ...entry, id }]), {
      code: "INVALID_ARGUMENT",
    });
  }
  assert.throws(() => createKnowledgeAdapterRegistry([{ id: "a" }]), {
    code: "INVALID_ARGUMENT",
  });
  assert.throws(
    () => createKnowledgeAdapterRegistry([{ ...entry, id: http.adapter }]),
    { code: "CONFLICT" },
  );
  assert.throws(() => createKnowledgeAdapterRegistry([entry, entry]), {
    code: "CONFLICT",
  });
  entry.create = () => {
    throw Error("registration mutated");
  };
  const service = await createKnowledgeService(named, {
    adapterRegistry: registry,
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

test("one factory per service receives isolated frozen data and only its own lazy credential", async (t) => {
  const contexts = [],
    credentials = [],
    closed = [];
  const adapterRegistry = createKnowledgeAdapterRegistry([
    {
      id: named.adapter,
      async create(context) {
        const id = String(contexts.push(context));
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
    credentialRef: "user-key",
    options: { dataset: { id: 7 } },
  };
  const options = {
    adapterRegistry,
    async resolveCredential(ref) {
      credentials.push(ref);
      return "token";
    },
    get fileParser() {
      throw Error("no parser");
    },
  };
  const first = await createKnowledgeService(config, options);
  t.after(() => first.close());
  const second = await createKnowledgeService(
    {
      ...named,
      endpoint: http.endpoint,
      credentialRef: "second-key",
    },
    options,
  );
  t.after(() => second.close());
  assert.deepEqual(credentials, []);
  config.options.dataset.id = 9;
  assert.equal(contexts[0].options.dataset.id, 7);
  assert(Object.isFrozen(contexts[0].options.dataset));
  assert.deepEqual(Object.keys(contexts[0]).sort(), [
    "credential",
    "fetch",
    "options",
  ]);
  assert.deepEqual(contexts[1].options, {});
  assert.equal(contexts[1].endpoint, http.endpoint);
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
    adapterRegistry: createKnowledgeAdapterRegistry([
      { id: named.adapter, create },
    ]),
  });
  await assert.rejects(
    createKnowledgeService(
      named,
      withFactory(() => {
        throw Error("PRIVATE: driver failed");
      }),
    ),
    { code: "UNAVAILABLE", message: "Knowledge adapter initialization failed" },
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
    createKnowledgeService({ ...http, credentialRef: "secret" }),
    { code: "UNAUTHENTICATED" },
  );
  const invalid = [
    { ...named, adapter: http.adapter, options: http.options },
    ...[
      {},
      { ...http.options, token: "raw" },
      { ...http.options, maxResults: 0 },
      { ...http.options, fields: { query: "limit" } },
      { ...http.options, fields: { text: "title" } },
      { ...http.options, fields: { path: "/test" } },
      { ...http.options, baseId: "" },
    ].map((options) => ({ ...http, options })),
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
      credentialRef: "faq-token",
      options: {
        ...http.options,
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
  const client = createKnowledgeClient(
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
  assert.equal(url, http.endpoint);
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
      credentialRef: "faq-token",
      options: { ...http.options, timeoutMs: 50 },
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
    message: "Knowledge adapter credential is unavailable",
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
