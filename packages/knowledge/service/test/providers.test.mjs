import test from "node:test";
import assert from "node:assert/strict";
import {
  createKnowledgeSearchProvider,
  createKnowledgeService,
  createKnowledgeProviderService,
} from "@mewvis/knowledge-service";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";

test("a query-only callback receives no database, identity, unrelated scopes or credentials", async (t) => {
  const calls = [];
  const provider = createKnowledgeSearchProvider({
    serviceId: "faq",
    base: { id: "public", name: "FAQ" },
    maxResults: 3,
    async probe() {
      return {
        status: "ready",
        checkedAt: new Date().toISOString(),
        checks: [],
      };
    },
    async search(...args) {
      calls.push(args);
      return [
        {
          title: "标题",
          text: "正文",
          rawResponse: "internal",
          source: { uri: "urn:faq", localPath: "/private" },
          location: { lines: { start: 1, end: 2, rawOffset: 456 } },
          metadata: { published: true },
        },
      ];
    },
  });
  const service = createKnowledgeProviderService(provider);
  t.after(() => service.close());
  const client = createKnowledgeClient(
    service.createTransport({
      subjectId: "caller",
      methods: ["bases.list", "search"],
      knowledgeBaseIds: ["public"],
    }),
  );
  const base = (await client.bases.list()).items[0];
  assert.deepEqual(base.capabilities.methods, ["bases.list", "search"]);
  const q = { knowledgeBaseIds: [base.id], query: "问题" };
  await assert.rejects(
    client.search({ ...q, knowledgeBaseIds: ["public", "hidden"] }),
    { code: "PERMISSION_DENIED" },
  );
  await assert.rejects(client.search({ ...q, mode: "vector" }), {
    code: "NOT_SUPPORTED",
  });
  await assert.rejects(
    client.search({ ...q, filter: { operator: "eq", field: "n", value: 1 } }),
    { code: "NOT_SUPPORTED" },
  );
  assert.equal(calls.length, 0);
  const result = await client.search(q);
  assert.equal(result.hits[0].knowledgeBaseId, "public");
  assert.deepEqual(result.hits[0].source, { uri: "urn:faq" });
  assert.deepEqual(result.hits[0].location, { lines: { start: 1, end: 2 } });
  assert.deepEqual(result.hits[0].metadata, { published: true });
  assert(!("rawResponse" in result.hits[0]));
  assert.deepEqual(calls[0].slice(0, 2), ["问题", 3]);
  assert(calls[0][2] instanceof AbortSignal);
  await service.close();
  await assert.rejects(client.search(q), { code: "UNAVAILABLE" });
});

test("delegated provider rejects out-of-scope results and cancels slow queries", async (t) => {
  let aborted = false;
  const service = createKnowledgeProviderService({
    transport: {
      version: 2,
      async request(input, { signal }) {
        if (input.params.query === "slow")
          await new Promise((resolve) =>
            signal.addEventListener("abort", () => {
              aborted = true;
              resolve();
            }),
          );
        return {
          version: 2,
          ok: true,
          value: {
            hits: [
              { id: "x", knowledgeBaseId: "other", title: "X", text: "Y" },
            ],
            diagnostics: {
              status: "complete",
              elapsedMs: 1,
              targets: [{ knowledgeBaseId: "team", status: "ok" }],
              warnings: [],
            },
          },
        };
      },
    },
  });
  t.after(() => service.close());
  const input = { knowledgeBaseIds: ["team"], query: "test" };
  await assert.rejects(service.search(input), { code: "INVALID_RESPONSE" });
  await assert.rejects(
    service.search({ ...input, query: "slow" }, { timeoutMs: 15 }),
    { code: "TIMEOUT" },
  );
  assert.equal(aborted, true);
});

test("typed operations derive capabilities, scope idempotency and validate custom responses", async (t) => {
  let closed = 0;
  const calls = [];
  const implementation = defineKnowledgeProvider({
    serviceId: "catalog",
    capabilities: { idempotency: true },
    handlers: {
      "bases.list"(_, { capabilities }) {
        return {
          items: ["a", "b"].map((id) => ({
            id,
            name: id,
            state: "ready",
            capabilities: {
              ...capabilities,
              methods: [...capabilities.methods, "search"],
            },
          })),
          nextCursor: null,
        };
      },
      "bases.update"({ knowledgeBaseId, patch }, context) {
        calls.push(context);
        return {
          id: knowledgeBaseId,
          ...patch,
          state: "ready",
          capabilities: context.capabilities,
        };
      },
      "documents.get"({ knowledgeBaseId, documentId }) {
        if (documentId === "bug") throw new Error("secret driver failure");
        return {
          id: documentId,
          knowledgeBaseId: "wrong-" + knowledgeBaseId,
          title: "doc",
          text: "raw",
          state: "ready",
        };
      },
    },
    async close() {
      closed++;
    },
  });
  const service = await createKnowledgeService({
    provider: "custom",
    implementation,
  });
  t.after(() => service.close());
  const client = (subjectId) =>
    createKnowledgeClient(
      service.createTransport({
        subjectId,
        knowledgeBaseIds: ["a"],
        methods: [
          "service.describe",
          "bases.list",
          "bases.update",
          "documents.get",
          "search",
        ],
      }),
    );
  const a = client("alice");
  const expected = [
    "service.describe",
    "bases.list",
    "bases.update",
    "documents.get",
  ];
  assert.deepEqual((await a.service.describe()).capabilities.methods, expected);
  const catalog = await a.bases.list();
  assert.deepEqual(
    catalog.items.map((item) => item.id),
    ["a"],
  );
  assert.deepEqual(catalog.items[0].capabilities.methods, expected);
  const patch = { knowledgeBaseId: "a", patch: { name: "name" } };
  await assert.rejects(a.bases.update({ ...patch, knowledgeBaseId: "b" }), {
    code: "PERMISSION_DENIED",
  });
  assert.equal(calls.length, 0);
  for (const user of [a, client("alice"), client("bob")])
    await user.bases.update(patch, { idempotencyKey: "same-key" });
  assert.equal(calls[0].idempotencyKey, calls[1].idempotencyKey);
  assert.notEqual(calls[0].idempotencyKey, calls[2].idempotencyKey);
  assert.notEqual(calls[0].idempotencyKey, "same-key");
  assert(!JSON.stringify(calls).includes("alice"));
  await assert.rejects(a.search({ knowledgeBaseIds: ["a"], query: "q" }), {
    code: "NOT_SUPPORTED",
  });
  await assert.rejects(
    a.documents.get({ knowledgeBaseId: "a", documentId: "foreign" }),
    { code: "INVALID_RESPONSE" },
  );
  await assert.rejects(
    a.documents.get({ knowledgeBaseId: "a", documentId: "bug" }),
    { code: "TRANSPORT_ERROR", message: "Provider request failed" },
  );
  await Promise.all([service.close(), service.close()]);
  assert.equal(closed, 1);
});

test("custom providers must be code and cannot accidentally select storage or advertise missing byte gateways", async () => {
  for (const config of [
    { provider: "custom" },
    {
      provider: "custom",
      implementation: { transport: { version: 2, request: "function" } },
    },
    {
      provider: "custom",
      implementation: { transport: { version: 2, async request() {} } },
      storage: { kind: "sqlite", directory: "unused" },
    },
  ])
    await assert.rejects(createKnowledgeService(config), {
      code: "INVALID_ARGUMENT",
    });
  const noTransfers = defineKnowledgeProvider({
    serviceId: "test",
    handlers: { "attachments.createUpload"() {} },
  });
  assert.throws(() => createKnowledgeProviderService(noTransfers), {
    code: "INVALID_ARGUMENT",
  });
  for (const method of ["service.describe", "invalid"]) {
    assert.throws(
      () =>
        defineKnowledgeProvider({
          serviceId: "test",
          handlers: { [method]() {} },
        }),
      { code: "INVALID_ARGUMENT" },
    );
  }
});
