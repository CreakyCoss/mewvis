import assert from "node:assert/strict";
import test from "node:test";
import {
  Knowledge,
  createKnowledgeSDK,
  defineKnowledgeProvider,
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
test("provider discovery and validation are isolated from storage and reject invalid input before opening", async () => {
  let opens = 0,
    closes = 0;
  const driver = {
    id: "sample",
    name: "Sample",
    configSchema: schema,
    connect(config) {
      opens++;
      assert.ok(Object.isFrozen(config.params));
      assert.equal(config.params.limit, 2);
      return defineKnowledgeProvider({
        serviceId: "example",
        handlers: {
          "service.probe": () => ({
            status: "ready",
            checks: [{ name: "catalog", status: "ok" }],
            checkedAt: new Date().toISOString(),
          }),
        },
        close: async () => {
          closes++;
        },
      });
    },
  };
  const sdk = createKnowledgeSDK([driver]);
  assert.deepEqual(
    Knowledge.listProviders().map((d) => d.id),
    ["mewvis"],
  );
  assert.throws(() => Knowledge.getProvider("sample"), {
    code: "NOT_SUPPORTED",
  });
  assert.throws(() => createKnowledgeSDK([driver, driver]), {
    code: "CONFLICT",
  });
  assert.ok(Object.isFrozen(sdk.getProvider("sample").configSchema.properties));
  const provider = "sample";
  const config = { apiKey: "sensitive", params: { collections: ["a"] } };
  for (const bad of [
    {},
    { ...config, unexpected: 1 },
    { ...config, params: { collections: ["x"] } },
    { ...config, params: { collections: [], limit: 10 } },
  ]) {
    await assert.rejects(
      sdk.connect({ provider, config: bad }),
      (err) =>
        err.code === "INVALID_ARGUMENT" && !err.message.includes("sensitive"),
    );
  }
  assert.throws(
    () => sdk.validateConfig({ provider, config, name: "stored" }),
    { code: "INVALID_ARGUMENT" },
  );
  assert.equal(opens, 0);
  assert.equal(
    (await sdk.testConnection({ provider, config })).status,
    "ready",
  );
  assert.equal(closes, 1);
  const client = await sdk.connect({ provider, config });
  assert.equal(config.params.limit, undefined);
  await Promise.all([client.close(), client.close()]);
  assert.equal(closes, 2);
  await assert.rejects(client.service.describe(), { code: "UNAVAILABLE" });
});

test("registration rejects invalid schemas and never includes default credentials", () => {
  const register = (rule) =>
    createKnowledgeSDK([
      {
        id: "one",
        name: "One",
        connect() {
          throw Error("not reached");
        },
        configSchema: {
          type: "object",
          additionalProperties: false,
          properties: { field: rule },
        },
      },
    ]);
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
