import assert from "node:assert/strict";
import test from "node:test";
import { base, capabilities } from "./fixtures.mjs";
import {
  Knowledge,
  parseProviderDescriptor,
  validateProviderConfig,
} from "@mewvis/knowledge-sdk";

const schema = {
  type: "object",
  additionalProperties: false,
  required: ["apiKey", "params"],
  properties: {
    apiKey: { type: "string", writeOnly: true, minLength: 1 },
    params: {
      type: "object",
      additionalProperties: false,
      required: ["collections"],
      properties: {
        collections: {
          type: "array",
          minItems: 1,
          items: { type: "string", enum: ["a", "b"] },
        },
        limit: { type: "integer", minimum: 1, maximum: 3, default: 2 },
      },
    },
  },
};
test("only the service endpoint can be used to connect, and provider discovery is scoped to it", async () => {
  assert.deepEqual(Object.keys(Knowledge), ["connect"]);
  const endpoint = "http://127.0.0.1:4317";
  const descriptor = { id: "sample", name: "Sample", configSchema: schema };
  const fetch = async (url, init) => {
    assert.equal(url, endpoint + "/api/knowledge/connections");
    assert.deepEqual(JSON.parse(init.body), { action: "info" });
    return Response.json({ enabled: true, providers: [descriptor] });
  };
  for (const options of [
    { provider: "mewvis", config: { endpoint } },
    { endpoint, provider: "sample" },
    { endpoint, config: {} },
    { endpoint, apiKey: "sensitive" },
    { endpoint, onUnauthenticated: true },
  ]) {
    await assert.rejects(Knowledge.connect({ ...options, fetch }), {
      code: "INVALID_ARGUMENT",
    });
  }
  const service = await Knowledge.connect({ endpoint, fetch });
  assert.deepEqual(await service.providers.list(), [descriptor]);
  await assert.rejects(service.providers.get("mewvis"), {
    code: "NOT_SUPPORTED",
  });
  const provider = await service.providers.get("sample");
  assert.ok(Object.isFrozen(provider.configSchema.properties));
  const config = { apiKey: "sensitive", params: { collections: ["a"] } };
  for (const bad of [
    {},
    { ...config, unexpected: 1 },
    { ...config, params: { collections: ["x"] } },
    { ...config, params: { collections: [], limit: 10 } },
  ]) {
    assert.throws(
      () => validateProviderConfig(provider.configSchema, bad),
      (err) =>
        err.code === "INVALID_ARGUMENT" && !err.message.includes("sensitive"),
    );
  }
  const result = validateProviderConfig(provider.configSchema, config);
  assert.equal(result.params.limit, 2);
  assert.equal(config.params.limit, undefined);
  assert.ok(Object.isFrozen(result.params));
  await service.close();
  await assert.rejects(service.providers.list(), { code: "UNAVAILABLE" });
});
test("only an established service session losing authentication requests login", async () => {
  let expired = true;
  let notifications = 0;
  const actions = [];
  const options = {
    endpoint: "http://localhost:4317",
    onUnauthenticated: () => notifications++,
    async fetch(_url, init) {
      const { action } = JSON.parse(init.body);
      actions.push(action);
      if (!expired && action === "info")
        return Response.json({ enabled: true, providers: [] });
      return new Response("denied", { status: 401 });
    },
  };
  const denied = { code: "UNAUTHENTICATED" };
  await assert.rejects(Knowledge.connect(options), denied);
  assert.equal(notifications, 0);
  expired = false;
  const workspace = await Knowledge.connect(options);
  await assert.rejects(
    workspace.connections.test({ provider: "builtin", config: {} }),
    denied,
  );
  await new Promise(setImmediate);
  assert.equal(notifications, 0);
  expired = true;
  await Promise.all([
    assert.rejects(workspace.connections.list(), denied),
    assert.rejects(workspace.connections.list(), denied),
  ]);
  await new Promise(setImmediate);
  assert.equal(notifications, 1);
  assert.deepEqual(actions, [
    "info",
    "info",
    "test",
    "info",
    "list",
    "list",
    "info",
  ]);
  await workspace.close();
});

test("registration rejects invalid schemas and never includes default credentials", () => {
  const register = (rule) =>
    parseProviderDescriptor({
      id: "one",
      name: "One",
      configSchema: {
        type: "object",
        additionalProperties: false,
        properties: { field: rule },
      },
    });
  for (const rule of [
    { type: "string", writeOnly: true, default: "hidden" },
    {
      type: "object",
      additionalProperties: false,
      properties: { key: { type: "string", writeOnly: true } },
      default: { key: "hidden" },
    },
    { type: "string", enum: "invalid" },
    { type: "number", minimum: 10, maximum: 1 },
    { type: "object", properties: {}, additionalProperties: true },
    { type: "string", unexpected: true },
  ])
    assert.throws(() => register(rule), { code: "INVALID_ARGUMENT" });
});

test("workspace control replies are checked before they can redirect a client to another connection", async () => {
  const endpoint = "http://localhost:4317/";
  const profile = {
    id: "other",
    provider: "builtin",
    name: "Other",
    config: {},
  };
  const workspace = await Knowledge.connect({
    endpoint,
    fetch: async (url, init) => {
      assert.equal(url, endpoint + "api/knowledge/connections");
      assert.equal(init.redirect, "error");
      const { action } = JSON.parse(init.body);
      return Response.json(
        action === "info" ? { enabled: true, providers: [] } : profile,
      );
    },
  });
  await assert.rejects(workspace.open("expected"), {
    code: "INVALID_RESPONSE",
  });
  await assert.rejects(workspace.connections.remove("expected"), {
    code: "INVALID_RESPONSE",
  });
  await workspace.close();
  await assert.rejects(workspace.connections.list(), { code: "UNAVAILABLE" });
});
test("malformed, unavailable and unauthenticated management endpoints return SDK errors", async () => {
  const endpoint = "http://localhost:4317";
  await assert.rejects(Knowledge.connect({ endpoint: "not a URL" }), {
    code: "INVALID_ARGUMENT",
  });
  for (const [fetch, code] of [
    [async () => new Response("not JSON"), "INVALID_RESPONSE"],
    [async () => new Response("denied", { status: 401 }), "UNAUTHENTICATED"],
    [
      async () => {
        throw new Error("offline");
      },
      "TRANSPORT_ERROR",
    ],
    [
      async () => Response.json({ enabled: true, providers: [{}] }),
      "INVALID_RESPONSE",
    ],
  ]) {
    await assert.rejects(Knowledge.connect({ endpoint, fetch }), { code });
  }
});

test("old servers cannot surface the retired sample or accept new sample connections", async () => {
  const sample = { id: "old", provider: "mock", name: "Old", config: {} };
  const saved = { id: "local", provider: "builtin", name: "Local", config: {} };
  const workspace = await Knowledge.connect({
    endpoint: "http://localhost:4317",
    async fetch(_url, init) {
      switch (JSON.parse(init.body).action) {
        case "info":
          return Response.json({
            enabled: true,
            providers: [
              {
                id: "mock",
                name: "Old",
                configSchema: {
                  type: "object",
                  properties: {},
                  additionalProperties: false,
                },
              },
            ],
          });
        case "list":
          return Response.json([sample, saved]);
        case "get":
          return Response.json(sample);
        default:
          assert.fail("Sample writes must not be forwarded");
      }
    },
  });
  assert.deepEqual(await workspace.providers.list(), []);
  assert.deepEqual(await workspace.connections.list(), [saved]);
  const blocked = { code: "NOT_SUPPORTED" };
  await assert.rejects(workspace.connections.create(sample), blocked);
  await assert.rejects(
    workspace.connections.update(sample.id, sample),
    blocked,
  );
  await assert.rejects(workspace.connections.test(sample), blocked);
  await assert.rejects(workspace.open(sample.id), blocked);
  await workspace.close();
});

test("catalog follows each cursor independently and isolates broken connections without dropping empty or non-searchable bases", async (t) => {
  const profiles = ["one", "loop", "two", "empty"].map((id) => ({
    id,
    name: "Team",
    provider: "custom",
    config: { address: "private" },
  }));
  const requests = [];
  const workspace = await Knowledge.connect({
    endpoint: "http://localhost:4317",
    async fetch(_url, init) {
      const { action, method, params, id } = JSON.parse(init.body);
      if (action === "info")
        return Response.json({ enabled: false, providers: [] });
      if (action === "list") return Response.json(profiles);
      if (action === "get")
        return Response.json(profiles.find((p) => p.id === id));
      const key = new Headers(init.headers).get("x-knowledge-connection");
      requests.push([key, method, params.cursor]);
      const success = (value) => Response.json({ version: 2, ok: true, value });
      if (method === "service.describe")
        return success({ protocolVersion: 2, serviceId: key, capabilities });
      assert.equal(method, "bases.list");
      if (key === "empty") return success({ items: [], nextCursor: null });
      if (!params.cursor)
        return success({ items: [base], nextCursor: "second" });
      return success({
        items: [
          {
            ...base,
            id: "base-b",
            state: "unavailable",
            capabilities: { ...capabilities, methods: ["bases.list"] },
          },
        ],
        nextCursor: key === "loop" ? "second" : null,
      });
    },
  });
  t.after(() => workspace.close());
  const catalog = await workspace.catalog.list();
  assert.deepEqual(
    catalog.connections.map((c) => c.id),
    ["one", "two", "empty"],
  );
  assert.deepEqual(
    catalog.connections.map((c) => c.bases.map((b) => b.id)),
    [[base.id, "base-b"], [base.id, "base-b"], []],
  );
  assert.deepEqual(catalog.unavailable, [
    { id: "loop", name: "Team", provider: "custom", code: "INVALID_RESPONSE" },
  ]);
  assert.equal(requests.length, 11);
  assert.ok(!JSON.stringify(catalog).includes("private"));
  await assert.rejects(workspace.catalog.list({ connectionId: "loop" }), {
    code: "INVALID_RESPONSE",
  });
});
