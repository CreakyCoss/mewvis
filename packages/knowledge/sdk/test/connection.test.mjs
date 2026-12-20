import assert from "node:assert/strict";
import test from "node:test";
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
    workspace.connections.test({ provider: "mock", config: {} }),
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
  const profile = { id: "other", provider: "mock", name: "Other", config: {} };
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
