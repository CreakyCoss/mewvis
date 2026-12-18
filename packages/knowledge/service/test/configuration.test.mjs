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
      storage: { kind: "sqlite", directory: "/caller/owned/knowledge" },
    },
    {
      provider: "builtin",
      storage: {
        kind: "mongodb",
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
  ];
  for (const config of configs) {
    const result = parseKnowledgeProviderConfiguration(config);
    assert.deepEqual(result, config);
    assert.notEqual(result.storage, config.storage);
    assert.ok(Object.isFrozen(result.storage));
    assert.ok(!Object.isFrozen(config.storage));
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
      storage: { kind: "sqlite", directory: "/caller/metadata" },
      attachmentStorage,
    });
    assert.deepEqual(config.attachmentStorage, attachmentStorage);
    assert.ok(Object.isFrozen(config.attachmentStorage));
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
        endpoint: "https://knowledge.example/rpc",
        attachmentStorage: { kind: "local", storageId: "a", directory: "/a" },
      }),
    (error) => error.code === "INVALID_ARGUMENT",
  );
});

test("configuration validation does not invent storage or accept secrets in public fields", () => {
  for (const config of [
    {},
    { backend: {} },
    { provider: "builtin", storage: { kind: "sqlite", directory: " " } },
    {
      provider: "builtin",
      storage: { kind: "sqlite", directory: "/a", hostDatabase: "/config.db" },
    },
    {
      provider: "builtin",
      storage: {
        kind: "mongodb",
        uri: "mongodb://user:password@localhost:27017",
        database: "a",
      },
    },
    {
      provider: "builtin",
      storage: { kind: "mongodb", uri: "http://localhost", database: "a" },
    },
    {
      provider: "mewvis",
      endpoint: "file:///data",
    },
    {
      provider: "mewvis",
      endpoint: "https://user:password@example.com",
    },
    {
      provider: "mewvis",
      endpoint: "https://example.com",
      apiKey: "secret",
    },
    {
      provider: "mewvis",
      endpoint: "https://example.com",
      embedding: {
        provider: "other",
        endpoint: "https://example.com",
        model: "other",
      },
    },
    {
      provider: "builtin",
      storage: { kind: "sqlite", directory: "/a" },
      embedding: {
        provider: "cloud",
        endpoint: "https://example.com",
        model: "m",
        dimensions: 0,
      },
    },
  ])
    assert.throws(
      () => parseKnowledgeProviderConfiguration(config),
      (error) => error.code === "INVALID_ARGUMENT",
    );
});

test("provider selection keeps credentials and storage separate and rejects obsolete backend configs", async () => {
  const { parseKnowledgeProviderConfiguration: parse } =
    await import("@mewvis/knowledge-service/configuration");
  const storage = { kind: "sqlite", directory: "/example" };
  const remote = {
    provider: "mewvis",
    endpoint: "http://127.0.0.1:4321/api/knowledge",
    credentialRef: "api",
  };
  for (const backend of [
    storage,
    { kind: "remote", ...remote },
    { kind: "remote", ...remote, provider: "mewvis-v1" },
  ])
    assert.throws(() => parse({ backend }), { code: "INVALID_ARGUMENT" });
  for (const item of [
    remote,
    { provider: "mock" },
    { provider: "builtin", storage },
  ])
    assert.deepEqual(parse(item), item);
  for (const item of [
    { provider: "mock", storage },
    { provider: "custom", implementation: "external.js" },
    { provider: "builtin" },
    { ...remote, storage },
    { ...remote, token: "x" },
    { ...remote, endpoint: "https://user:secret@example.test" },
  ])
    assert.throws(() => parse(item), { code: "INVALID_ARGUMENT" });
});

test("a named adapter accepts immutable data only and rejects legacy remote names", async () => {
  const { parseKnowledgeProviderConfiguration: parse } =
    await import("@mewvis/knowledge-service/configuration");
  const remote = {
    provider: "adapter",
    adapter: "company.catalog-v2",
    endpoint: "https://example.test/search",
    credentialRef: "company",
    options: { base: { name: "Docs" } },
  };
  const result = parse(remote);
  assert.deepEqual(result, remote);
  assert.throws(
    () =>
      parse({
        backend: {
          kind: "remote",
          provider: remote.adapter,
          endpoint: remote.endpoint,
        },
      }),
    { code: "INVALID_ARGUMENT" },
  );
  remote.options.base.name = "updated";
  assert.equal(result.options.base.name, "Docs");
  assert(Object.isFrozen(result.options.base));
  assert.deepEqual(parse({ provider: "adapter", adapter: "in-process" }), {
    provider: "adapter",
    adapter: "in-process",
  });
  for (const patch of [
    ...[
      "",
      "mock",
      "builtin",
      "mewvis",
      "custom",
      "adapter",
      "../file",
      "@scope/pkg",
      "http://host",
      "__proto__",
      "a..b",
      "UPPER",
      "x".repeat(65),
    ].map((adapter) => ({ adapter })),
    { storage: {} },
    { embedding: {} },
    { token: "secret" },
    { implementation: "module.js" },
    { options: [] },
    { endpoint: "https://a:b@example.org" },
    { endpoint: "https://example.org?secret=x" },
    { endpoint: "file:///tmp/adapter" },
    { credentialRef: " " },
    { options: { getToken() {} } },
  ])
    assert.throws(() => parse({ ...remote, ...patch }), {
      code: "INVALID_ARGUMENT",
    });
});

test("file destinations must be explicit secure origins or loopback HTTP", () => {
  for (const provider of [
    { provider: "mewvis", endpoint: "https://example.org/rpc" },
    { provider: "adapter", adapter: "files" },
  ]) {
    const transferOrigins = [
      "https://files.example",
      "http://127.0.0.1:8000",
      "http://[::1]:8080",
    ];
    assert.deepEqual(
      parseKnowledgeProviderConfiguration({ ...provider, transferOrigins })
        .transferOrigins,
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
            transferOrigins: [origin],
          }),
        { code: "INVALID_ARGUMENT" },
      );
    }
  }
});
