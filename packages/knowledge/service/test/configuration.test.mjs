import test from "node:test";
import assert from "node:assert/strict";
import {
  parseKnowledgeProviderConfiguration,
  parseKnowledgeAttachmentStorageConfiguration,
} from "@mewvis/knowledge-service/configuration";

test("caller-selected backends are explicit, isolated host configuration", () => {
  const configs = [
    {
      provider: "builtin",
      config: { directory: "/caller/owned/knowledge", files: true },
    },
    {
      provider: "builtin",
      config: {
        files: true,
        mongodb: {
          uri: "mongodb://localhost:27017/?replicaSet=rs0",
          database: "knowledge_c",
          credentialRef: "mongo-secret",
        },
        embedding: {
          provider: "cloud-adapter",
          endpoint: "https://embedding.example/v1",
          model: "model-a",
          dimensions: 768,
          credentialRef: "embedding-secret",
        },
      },
    },
  ];
  for (const config of configs) {
    const result = parseKnowledgeProviderConfiguration(config);
    assert.deepEqual(result, config);
    assert.notEqual(result.config, config.config);
    assert.ok(Object.isFrozen(result.config));
    assert.ok(!Object.isFrozen(config.config));
  }
});

test("original storage is caller-selected independently from metadata storage and only references credentials", () => {
  for (const attachmentStorage of [
    {
      kind: "local",
      storageId: "originals-v1",
      directory: "/caller/owned/originals",
    },
    {
      kind: "object-storage",
      storageId: "originals-v1",
      provider: "aliyun-oss",
      bucket: "originals",
      region: "cn-hangzhou",
      credentialRef: "oss-credentials",
      prefix: "knowledge/",
    },
    {
      kind: "object-storage",
      storageId: "originals-v2",
      provider: "s3-compatible",
      bucket: "originals",
      endpoint: "https://objects.example",
      options: { forcePathStyle: true },
    },
    {
      kind: "custom",
      storageId: "originals-v3",
      provider: "caller-storage",
      credentialRef: "storage-credentials",
      options: { namespace: "a" },
    },
  ]) {
    const original =
      parseKnowledgeAttachmentStorageConfiguration(attachmentStorage);
    assert.deepEqual(original, attachmentStorage);
    assert.ok(Object.isFrozen(original));
    assert.notEqual(original, attachmentStorage);
    const config = parseKnowledgeProviderConfiguration({
      provider: "builtin",
      config: { directory: "/caller/metadata", attachmentStorage },
    });
    assert.deepEqual(config.config.attachmentStorage, attachmentStorage);
    assert.ok(Object.isFrozen(config.config.attachmentStorage));
  }
  for (const config of [
    {},
    { kind: "local", directory: "/a" },
    { kind: "local", storageId: "a", directory: " " },
    { kind: "object-storage", storageId: "a", provider: "oss" },
    {
      kind: "object-storage",
      storageId: "a",
      provider: "oss",
      bucket: "b",
      accessKeySecret: "secret",
    },
    {
      kind: "object-storage",
      storageId: "a",
      provider: "s3",
      bucket: "b",
      endpoint: "https://user:password@example.com",
    },
    {
      kind: "object-storage",
      storageId: "a",
      provider: "s3",
      bucket: "b",
      endpoint: "file:///data",
    },
    { kind: "custom", storageId: "a", provider: " " },
  ])
    assert.throws(
      () => parseKnowledgeAttachmentStorageConfiguration(config),
      (error) => error.code === "INVALID_ARGUMENT",
    );
  assert.throws(
    () =>
      parseKnowledgeProviderConfiguration({
        provider: "mewvis",
        config: {
          endpoint: "https://knowledge.example/rpc",
          attachmentStorage: { kind: "local", storageId: "a", directory: "/a" },
        },
      }),
    (error) => error.code === "INVALID_ARGUMENT",
  );
});

test("connection envelopes are strict and obsolete configuration formats are rejected", () => {
  const parse = parseKnowledgeProviderConfiguration;
  const endpoint = "https://example.com";
  for (const invalid of [
    {},
    { backend: {} },
    { provider: "builtin", storage: { kind: "sqlite", directory: "/a" } },
    { provider: "custom", implementation: "module.js" },
    { provider: "adapter", adapter: "weknora" },
    { provider: "mock" },
    { provider: "mewvis", endpoint },
    { provider: "mock", config: {}, storage: {} },
    ...[
      {},
      { directory: " " },
      { directory: "/a", hostDatabase: "/config.db" },
      {
        directory: "/a",
        embedding: { provider: "cloud", endpoint, model: "m", dimensions: 0 },
      },
      {
        directory: "/a",
        files: false,
        attachmentStorage: { kind: "local", storageId: "one", directory: "a" },
      },
      ...["http://localhost", "mongodb://user:password@localhost:27017"].map(
        (uri) => ({ mongodb: { uri, database: "a" } }),
      ),
    ].map((config) => ({ provider: "builtin", config })),
    ...[
      { endpoint, token: "abc", credentialRef: "other" },
      { endpoint, apiKey: "secret" },
      { endpoint, embedding: {} },
      { endpoint, credentialRef: " " },
      ...[
        "file:///data",
        "https://a:b@example.com",
        "https://example.org?secret=x",
      ].map((endpoint) => ({ endpoint })),
    ].map((config) => ({ provider: "mewvis", config })),
    { provider: "mock", config: { credentialRef: "SECRET" } },
    { provider: "mock", config: { transferOrigins: [] } },
    { provider: "mock", config: { getToken() {} } },
  ]) {
    assert.throws(() => parse(invalid), { code: "INVALID_ARGUMENT" });
  }
  assert.throws(() => parse({ provider: "../evil.js", config: {} }), {
    code: "NOT_SUPPORTED",
  });
});
test("SDK fields and trusted configuration share validation and defaults without exposing references", async () => {
  const { createServiceSDK } = await import("@mewvis/knowledge-service");
  const sdk = createServiceSDK();
  const publicInput = {
    provider: "weknora",
    config: {
      endpoint: "https://example.org/api/v1",
      baseId: "docs",
      apiKey: "secret",
    },
  };
  const serviceInput = {
    provider: "weknora",
    config: {
      endpoint: publicInput.config.endpoint,
      baseId: "docs",
      credentialRef: "API_KEY",
    },
  };
  const parse = parseKnowledgeProviderConfiguration;
  assert.deepEqual(parse(publicInput).config, sdk.validateConfig(publicInput));
  assert.equal(parse(serviceInput).config.allowImport, false);
  assert.throws(() => sdk.validateConfig(serviceInput), {
    code: "INVALID_ARGUMENT",
  });
  assert.throws(
    () =>
      parse({
        ...publicInput,
        config: { ...publicInput.config, credentialRef: "KEY" },
      }),
    { code: "INVALID_ARGUMENT" },
  );
  assert.throws(
    () =>
      parse({
        ...serviceInput,
        config: { ...serviceInput.config, baseId: "" },
      }),
    { code: "INVALID_ARGUMENT" },
  );
});
test("trusted startup keeps connection snapshots separate from host data", () => {
  const input = {
    provider: "http-search",
    config: {
      endpoint: "https://example.org/search",
      serviceId: "test",
      baseId: "docs",
      baseName: "Docs",
      fields: { title: "name" },
    },
  };
  const snapshot = parseKnowledgeProviderConfiguration(input);
  input.config.fields.title = "changed";
  assert.equal(snapshot.config.fields.title, "name");
  assert.ok(Object.isFrozen(snapshot.config.fields));
});

test("file destinations must be explicit secure origins or loopback HTTP", () => {
  for (const provider of [
    { provider: "mewvis", config: { endpoint: "https://example.org/rpc" } },
  ]) {
    const transferOrigins = [
      "https://files.example",
      "http://127.0.0.1:8000",
      "http://[::1]:8080",
    ];
    assert.deepEqual(
      parseKnowledgeProviderConfiguration({
        ...provider,
        config: { ...provider.config, transferOrigins },
      }).config.transferOrigins,
      transferOrigins,
    );
    for (const origin of [
      "*",
      "http://files.example",
      "https://*.example",
      "https://user@files.example",
      "https://files.example/dir",
      "https://files.example?query",
      "https://files.example;",
      "file:///tmp",
      "https://files.example#fragment",
    ]) {
      assert.throws(
        () =>
          parseKnowledgeProviderConfiguration({
            ...provider,
            config: { ...provider.config, transferOrigins: [origin] },
          }),
        { code: "INVALID_ARGUMENT" },
      );
    }
  }
});
