import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createHash } from "node:crypto";
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";
import { createKnowledgeHttpTransport } from "@mewvis/knowledge-sdk/http";
import { createServer } from "node:http";
import {
  registry as defaults,
  createProviderRegistry,
  createServiceSDK,
  createKnowledgeSearchProvider,
} from "@mewvis/knowledge-service";
import {
  providerOptions,
  loadKnowledgeConfiguration,
  startTestServer,
} from "./server.mjs";

async function fixture(t, options = {}) {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-connect-"));
  const config = {
    provider: "builtin",
    config: { directory },
  };
  const app = await startTestServer({
    configuration: config,
    port: 0,
    ...options,
  });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  return app;
}
function http(app, headers = {}) {
  return createKnowledgeClient(
    createKnowledgeHttpTransport({ endpoint: app.server.rpcEndpoint, headers }),
  );
}
async function manage(app, params, headers = {}) {
  const res = await fetch(app.server.rpcEndpoint + "/connections", {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(params),
  });
  return { status: res.status, body: await res.json() };
}
async function done(service, job) {
  for (let i = 0; i < 200; i++) {
    const value = await service.jobs.get({
      knowledgeBaseId: job.knowledgeBaseId,
      jobId: job.id,
    });
    if (!["queued", "running", "cancelling"].includes(value.state))
      return value;
    await delay(10);
  }
  assert.fail("Task did not complete");
}
async function upload(
  app,
  client,
  base,
  headers,
  text = "项目代号为葡萄。",
  name = "资料.txt",
) {
  const body = Buffer.from(text);
  const upload = await client.attachments.createUpload({
    knowledgeBaseId: base,
    fileName: name,
    mediaType: "text/plain",
    sizeBytes: body.length,
    sha256: createHash("sha256").update(body).digest("hex"),
  });
  const res = await fetch(app.server.rpcEndpoint + "/files", {
    method: "PUT",
    headers: { ...headers, "x-knowledge-transfer": upload.transfer.token },
    body,
  });
  assert.equal(res.status, 200);
  const ref = { knowledgeBaseId: base, attachmentId: upload.attachment.id };
  await client.attachments.completeUpload(ref);
  return ref;
}
test("local management tests and switches isolated sessions without exposing upstream credentials", async (t) => {
  const upstream = await fixture(t, { web: false, token: "secret" });
  const base = await upstream.service.bases.create({ name: "团队资料" });
  const host = await fixture(t, { manageConnections: true, token: "local" });
  const headers = { authorization: "Bearer local" };
  const profile = {
    action: "test",
    provider: "mewvis",
    config: { endpoint: upstream.server.rpcEndpoint, token: "secret" },
  };
  assert.equal((await manage(host, profile)).status, 401);
  const { body: info } = await manage(host, { action: "info" }, headers);
  assert.equal(info.enabled, true);
  assert.deepEqual(
    info.providers.map((p) => p.id),
    defaults.ids.filter((id) => defaults.get(id).allowBrowserConnections),
  );
  assert.equal(
    info.providers.some((p) => p.id === "builtin"),
    false,
  );
  assert.equal(
    info.providers.find((p) => p.id === "weknora").configSchema.properties
      .apiKey.writeOnly,
    true,
  );
  for (const request of [
    { action: "connect", provider: "builtin", config: { directory: "/tmp" } },
    {
      action: "connect",
      provider: "mewvis",
      endpoint: upstream.server.rpcEndpoint,
    },
    { ...profile, config: { ...profile.config, credentialRef: "SERVER_KEY" } },
  ])
    assert.equal((await manage(host, request, headers)).status, 400);
  assert.equal(
    (
      await manage(
        host,
        { ...profile, config: { ...profile.config, token: "wrong" } },
        headers,
      )
    ).status,
    401,
  );
  for (const endpoint of [
    "http://example.com/api",
    "http://user:pass@localhost:3000/",
    "https://example.com/?token=abc",
  ]) {
    assert.equal(
      (
        await manage(
          host,
          { ...profile, config: { ...profile.config, endpoint } },
          headers,
        )
      ).status,
      400,
    );
  }
  const probe = await manage(host, profile, headers);
  assert.equal(probe.status, 200);
  assert.equal(probe.body.firstBase, base.name);
  assert.equal(probe.body.id, undefined);
  assert(!JSON.stringify(probe).includes("secret"));
  const linked = await manage(host, { ...profile, action: "connect" }, headers);
  assert.equal(linked.status, 200);
  const via = { ...headers, "x-knowledge-connection": linked.body.id };
  assert.equal((await http(host, via).bases.list()).items[0].id, base.id);
  assert.deepEqual((await http(host, headers).bases.list()).items, []);
  assert.equal(
    (
      await manage(
        host,
        { action: "connect", provider: "mock", config: {} },
        via,
      )
    ).status,
    403,
  );
  await manage(host, { action: "close", id: linked.body.id }, headers);
  await assert.rejects(http(host, via).bases.list(), { code: "NOT_READY" });
});
test("read-only mock has no document dependencies and limited deployments cannot open other connections", async (t) => {
  const app = await fixture(t, {
    configuration: { provider: "mock", config: {} },
    manageConnections: true,
    access: { subjectId: "limited" },
  });
  const client = http(app);
  assert.equal(
    (await manage(app, { action: "connect", provider: "mock", config: {} }))
      .status,
    403,
  );
  const caps = (await client.service.describe()).capabilities;
  const [base] = (await client.bases.list({ limit: caps.limits.maxPageSize }))
    .items;
  const input = {
    knowledgeBaseIds: [base.id],
    query: "出差报销",
    limit: caps.limits.maxSearchResults,
  };
  const hit = (await client.search(input)).hits[0];
  assert.match(hit.text, /7 个自然日/);
  assert.equal(hit.documentId, undefined);
  assert.equal(
    (await client.search({ ...input, query: "无匹配" })).hits.length,
    0,
  );
  await assert.rejects(client.search({ ...input, limit: 20 }), {
    code: "INVALID_ARGUMENT",
  });
  await assert.rejects(client.documents.list({ knowledgeBaseId: base.id }), {
    code: "NOT_SUPPORTED",
  });
});
test("HTTP provider scopes forwarded bases, requests and byte grants, and imports files without sending extracted text", async (t) => {
  const upstream = await fixture(t, { web: false, token: "upstream" });
  const { id } = await upstream.service.bases.create({ name: "Allowed" });
  const other = await upstream.service.bases.create({ name: "Hidden" });
  const proxy = await fixture(t, {
    configuration: {
      provider: "mewvis",
      config: {
        endpoint: upstream.server.rpcEndpoint,
        credentialRef: "server",
      },
    },
    serviceOptions: {
      resolveCredential: (ref) => {
        assert.equal(ref, "server");
        return "upstream";
      },
    },
    access: { subjectId: "app", knowledgeBaseIds: [id] },
  });
  const client = http(proxy);
  const list = await client.bases.list();
  assert.deepEqual(
    list.items.map((b) => b.id),
    [id],
  );
  assert(!list.items[0].capabilities.methods.includes("bases.create"));
  await assert.rejects(client.bases.create({ name: "extra" }), {
    code: "PERMISSION_DENIED",
  });
  await assert.rejects(
    client.search({ knowledgeBaseIds: [id, other.id], query: "hi" }),
    { code: "PERMISSION_DENIED" },
  );
  const reference = await upload(proxy, client, id, {});
  const preview = await client.documents.preview(reference);
  assert.match(preview.text, /葡萄/);
  const input = {
    knowledgeBaseId: id,
    attachmentIds: [reference.attachmentId],
  };
  const receipt = await client.documents.importFiles(input, {
    idempotencyKey: "import-1",
  });
  assert.equal(
    (await client.documents.importFiles(input, { idempotencyKey: "import-1" }))
      .id,
    receipt.id,
  );
  assert.equal((await done(client, receipt)).state, "succeeded");
  const [doc] = (await client.documents.list({ knowledgeBaseId: id })).items;
  assert.equal(doc.text, undefined);
  const reparse = await client.documents.reparse({
    knowledgeBaseId: id,
    documentId: doc.id,
  });
  assert.equal((await done(client, reparse)).state, "succeeded");
  const download = await client.attachments.createDownload(reference);
  await assert.rejects(
    proxy.service
      .createAttachmentGateway({ subjectId: "other" })
      .download(download.transfer.token),
    { code: "PERMISSION_DENIED" },
  );
  const bytes = await fetch(proxy.server.rpcEndpoint + "/files", {
    headers: { "x-knowledge-transfer": download.transfer.token },
  });
  assert.equal(await bytes.text(), preview.text);
  assert.equal(
    (await upstream.service.search({ knowledgeBaseIds: [id], query: "葡萄" }))
      .hits[0].documentId,
    doc.id,
  );
});
test("an injected parser controls accepted formats and supplies the indexed text", async (t) => {
  let calls = 0;
  const app = await fixture(t, {
    serviceOptions: {
      fileParser: {
        extensions: [".DATA"],
        maxBatchBytes: 512,
        async parse(name, bytes, signal) {
          assert.equal(name, "示例.data");
          assert.equal(Buffer.from(bytes).toString(), "input");
          assert(!signal.aborted);
          calls++;
          return {
            title: "自定义格式",
            text: calls === 1 ? "预览" : "正式资料",
          };
        },
      },
    },
  });
  const client = http(app);
  const { id: knowledgeBaseId } = await client.bases.create({
    name: "第三方解析",
  });
  const denied = await upload(app, client, knowledgeBaseId, {});
  await assert.rejects(client.documents.preview(denied), {
    code: "NOT_SUPPORTED",
  });
  await assert.rejects(
    client.documents.importFiles({
      knowledgeBaseId,
      attachmentIds: [denied.attachmentId],
    }),
    { code: "NOT_SUPPORTED" },
  );
  assert.equal(calls, 0);
  const ref = await upload(
    app,
    client,
    knowledgeBaseId,
    {},
    "input",
    "示例.data",
  );
  assert.equal((await client.documents.preview(ref)).text, "预览");
  const job = await client.documents.importFiles({
    knowledgeBaseId,
    attachmentIds: [ref.attachmentId],
  });
  assert.equal((await done(client, job)).state, "succeeded");
  const result = await client.search({
    knowledgeBaseIds: [knowledgeBaseId],
    query: "正式资料",
  });
  assert.equal(result.hits[0].text, "正式资料");
  assert.equal(result.hits[0].source.attachmentId, ref.attachmentId);
  assert.equal(calls, 2);
});

test("queued file jobs protect originals through restart, support cancellation and retain published text on failure", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-file-job-"));
  const configuration = {
    provider: "builtin",
    config: { directory },
  };
  const parser = {
    extensions: [".txt"],
    maxBatchBytes: 1024,
    parse: async () => new Promise(() => {}),
  };
  let app = await startTestServer({
    configuration,
    port: 0,
    serviceOptions: { fileParser: parser },
  });
  t.after(async () => {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  });
  const base = await app.service.bases.create({ name: "restart" });
  const ref = await upload(app, http(app), base.id, {});
  const input = { knowledgeBaseId: base.id, attachmentIds: [ref.attachmentId] };
  const cancelled = await app.service.documents.importFiles(input);
  await app.service.jobs.cancel({
    knowledgeBaseId: base.id,
    jobId: cancelled.id,
  });
  assert.equal((await done(app.service, cancelled)).state, "cancelled");
  const receipt = await app.service.documents.importFiles(input);
  await delay(15);
  await assert.rejects(app.service.attachments.delete(ref), {
    code: "CONFLICT",
  });
  await app.close();
  app = await startTestServer({ configuration, port: 0 });
  assert.equal((await done(app.service, receipt)).state, "succeeded");
  const doc = (await app.service.documents.list({ knowledgeBaseId: base.id }))
    .items[0];
  const bad = await upload(
    app,
    http(app),
    base.id,
    {},
    "invalid",
    "broken.pdf",
  );
  const failed = await app.service.documents.importFiles({
    ...input,
    attachmentIds: [bad.attachmentId],
    replaceDocumentId: doc.id,
    duplicatePolicy: "replace",
  });
  assert.equal((await done(app.service, failed)).state, "failed");
  assert.equal(
    (
      await app.service.documents.get({
        knowledgeBaseId: base.id,
        documentId: doc.id,
      })
    ).text,
    "项目代号为葡萄。",
  );
});

test("custom provider can accept a file without preview, document listing or local storage", async (t) => {
  const stamp = new Date().toISOString();
  const caps = {
    methods: [
      "service.describe",
      "documents.importFiles",
      "attachments.createUpload",
      "attachments.completeUpload",
    ],
    searchModes: [],
    filterOperators: [],
    idempotency: false,
  };
  const content = [];
  const implementation = {
    transport: {
      version: 2,
      async request({ method, params }) {
        const ok = (value) => ({ version: 2, ok: true, value });
        if (method === "service.describe")
          return ok({
            serviceId: "external",
            capabilities: caps,
            protocolVersion: 2,
          });
        if (method === "attachments.createUpload")
          return ok({
            attachment: {
              ...params,
              id: "file-id",
              createdAt: stamp,
              updatedAt: stamp,
              state: "pending",
            },
            transfer: {
              kind: "host",
              token: "private-token",
              expiresAt: new Date(Date.now() + 60000).toISOString(),
            },
          });
        if (method === "attachments.completeUpload")
          return ok({
            knowledgeBaseId: "team",
            id: params.attachmentId,
            fileName: "资料.txt",
            mediaType: "text/plain",
            sizeBytes: 3,
            sha256: createHash("sha256").update("abc").digest("hex"),
            state: "ready",
            createdAt: stamp,
            updatedAt: stamp,
          });
        assert.equal(method, "documents.importFiles");
        assert.deepEqual(params, {
          knowledgeBaseId: "team",
          attachmentIds: ["file-id"],
        });
        return ok({
          knowledgeBaseId: "team",
          id: "task",
          kind: "import",
          state: "succeeded",
          progress: { processed: 1, total: 1, skipped: 0, failed: 0 },
          createdAt: stamp,
          updatedAt: stamp,
        });
      },
    },
    bytes: {
      async upload(key, body) {
        assert.equal(key, "private-token");
        for await (const chunk of body) content.push(chunk);
      },
      async download() {
        throw Error("unavailable");
      },
    },
  };
  const app = await fixture(t, {
    ...providerOptions(() => implementation),
  });
  const client = http(app);
  const description = await client.service.describe();
  assert(!description.capabilities.methods.includes("documents.preview"));
  const ref = await upload(app, client, "team", {}, "abc");
  assert.equal(Buffer.concat(content).toString(), "abc");
  assert.equal(
    (
      await client.documents.importFiles({
        knowledgeBaseId: ref.knowledgeBaseId,
        attachmentIds: [ref.attachmentId],
      })
    ).state,
    "succeeded",
  );
});

async function listen(t, handler) {
  const server = createServer(handler);
  await new Promise((resolve, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", resolve),
  );
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  );
  return "http://127.0.0.1:" + server.address().port;
}

test("one client imports and searches through a local function or an unrelated HTTP file and query API", async (t) => {
  const calls = [];
  const bytes = Buffer.from([0, 255, 128, 27]);
  const url = await listen(t, async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    calls.push({ path: req.url, key: req.headers["x-api-key"], body });
    res.setHeader("content-type", "application/json");
    if (req.url === "/index") res.end(JSON.stringify({ ticket: "t1" }));
    else if (req.url === "/status/t1") res.end(JSON.stringify({ done: true }));
    else if (req.url === "/ask")
      res.end(
        JSON.stringify([
          { name: "资料", excerpt: "项目代号为青梅。", privateToken: "hidden" },
        ]),
      );
    else res.writeHead(404).end();
  });
  const request = async (path, body, signal) => {
    const response = await fetch(url + path, {
      method: body ? "POST" : "GET",
      headers: { "x-api-key": "server-only" },
      body,
      signal,
      redirect: "error",
    });
    if (!response.ok) throw Error("provider failed");
    return response.json();
  };
  const stamp = new Date().toISOString();
  const receipt = (id, done) => ({
    id,
    state: done ? "succeeded" : "queued",
    createdAt: stamp,
    updatedAt: stamp,
    progress: { total: 1, processed: done ? 1 : 0, skipped: 0, failed: 0 },
  });
  for (const local of [true, false]) {
    const originals = [];
    const implementation = createKnowledgeSearchProvider({
      serviceId: "archive",
      base: { id: "team", name: "团队资料" },
      maxResults: 3,
      async probe() {
        return { status: "ready", checkedAt: stamp, checks: [] };
      },
      ingestion: {
        extensions: [".private"],
        maxImportDocuments: 1,
        async importFiles({ files: [file] }, signal) {
          if (local) {
            originals.push(Buffer.from(await file.body.arrayBuffer()));
            return receipt("t1", false);
          }
          const { ticket } = await request("/index", file.body, signal);
          return receipt(ticket, false);
        },
        async getJob(id, signal) {
          return receipt(
            id,
            local ||
              (
                await request(
                  "/status/" + encodeURIComponent(id),
                  undefined,
                  signal,
                )
              ).done,
          );
        },
      },
      async search(query, limit, signal) {
        if (local)
          return originals.map(() => ({
            title: "资料",
            text: "项目代号为青梅。",
          }));
        const rows = await request(
          "/ask",
          JSON.stringify({ question: query, k: limit }),
          signal,
        );
        return rows.map(({ name, excerpt }) => ({
          title: name,
          text: excerpt,
        }));
      },
    });
    const bound = providerOptions(() => implementation);
    const options = {
      ...bound,
      serviceOptions: {
        ...bound.serviceOptions,
        get fileParser() {
          throw Error("must not load a built-in parser");
        },
      },
    };
    const app = await fixture(t, { ...options, web: false });
    const client = http(app);
    const [base] = (await client.bases.list()).items;
    const methods = base.capabilities.methods;
    assert(
      methods.includes("documents.importFiles") && methods.includes("jobs.get"),
    );
    assert(
      !methods.includes("documents.preview") &&
        !methods.includes("documents.list"),
    );
    const ref = await upload(app, client, base.id, {}, bytes, "资料.private");
    const legacy = await fetch(app.server.rpcEndpoint + "/parse", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(ref),
    });
    assert.equal(legacy.status, 404);
    await legacy.body.cancel();
    await assert.rejects(client.documents.preview(ref), {
      code: "NOT_SUPPORTED",
    });
    const job = await client.documents.importFiles({
      knowledgeBaseId: base.id,
      attachmentIds: [ref.attachmentId],
    });
    assert.equal(job.state, "queued");
    assert.equal((await done(client, job)).state, "succeeded");
    const result = await client.search({
      knowledgeBaseIds: [base.id],
      query: "代号",
      limit: 2,
    });
    assert.deepEqual(result.hits, [
      {
        id: "hit-0",
        knowledgeBaseId: "team",
        title: "资料",
        text: "项目代号为青梅。",
      },
    ]);
    if (local) {
      assert.deepEqual(originals, [bytes]);
      assert.equal(calls.length, 0);
    }
  }
  assert.deepEqual(
    calls.map((c) => c.path),
    ["/index", "/status/t1", "/ask"],
  );
  assert(calls.every((c) => c.key === "server-only"));
  assert.deepEqual(calls[0].body, bytes);
  assert.deepEqual(JSON.parse(calls[2].body), { question: "代号", k: 2 });
});

test("startup file chooses pre-registered code for headless and standalone services with no client-side registration", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "knowledge-registration-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const configurationFile = join(dir, "knowledge.json");
  const save = (config) => writeFile(configurationFile, JSON.stringify(config));
  await save({
    provider: "builtin",
    config: {
      directory: "db",
      attachmentStorage: {
        kind: "local",
        storageId: "files",
        directory: "originals",
      },
    },
  });
  const builtin = await loadKnowledgeConfiguration(configurationFile);
  assert.equal(builtin.config.directory, join(dir, "db"));
  assert.equal(
    builtin.config.attachmentStorage.directory,
    join(dir, "originals"),
  );
  let starts = 0;
  const secrets = [];
  const deployments = [];
  const registry = createProviderRegistry(
    ["alpha", "beta"].map((id) => ({
      id,
      name: id,
      allowBrowserConnections: id === "alpha",
      credentialField: "accessCode",
      parseDeployment(config, directory) {
        deployments.push({ id, directory });
        return config;
      },
      configSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name"],
        properties: {
          name: { type: "string", minLength: 1 },
          accessCode: { type: "string", writeOnly: true },
          address: { type: "string", format: "uri" },
          mirrors: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              properties: { url: { type: "string", format: "uri" } },
            },
          },
        },
      },
      async create(options, context) {
        assert.equal(options.accessCode, undefined);
        if (context.credential) secrets.push(await context.credential());
        starts++;
        return createKnowledgeSearchProvider({
          serviceId: id,
          base: { id: "team", name: options.name },
          maxResults: 5,
          async probe() {
            return {
              status: "ready",
              checkedAt: new Date().toISOString(),
              checks: [{ name: "catalog", status: "ok" }],
            };
          },
          async search() {
            return [{ title: id, text: options.name }];
          },
        });
      },
    })),
  );
  const options = { configurationFile, serviceOptions: { registry } };
  await save({
    provider: "alpha",
    config: { name: "first" },
  });
  const standalone = await startTestServer({
    ...options,
    port: 0,
    manageConnections: true,
  });
  t.after(() => standalone.close());
  assert.equal(
    (
      await manage(standalone, {
        action: "connect",
        provider: "beta",
        config: { name: "disabled" },
      })
    ).status,
    400,
  );
  await save({
    provider: "beta",
    config: { name: "second" },
  });
  const headless = await startTestServer({ ...options, web: false, port: 0 });
  t.after(() => headless.close());
  const input = { knowledgeBaseIds: ["team"], query: "test" };
  assert.equal((await http(standalone).search(input)).hits[0].text, "first");
  assert.equal((await http(headless).search(input)).hits[0].text, "second");
  assert.equal(starts, 2);
  const sdk = createServiceSDK({ registry });
  const { body: info } = await manage(standalone, { action: "info" });
  assert.deepEqual(info.providers, [sdk.getProvider("alpha")]);
  assert.deepEqual(
    sdk.listProviders().map((p) => p.id),
    ["alpha", "beta"],
  );
  const request = {
    action: "connect",
    provider: "alpha",
    config: { name: "private", accessCode: "private-key" },
  };
  for (const extra of [
    { credentialRef: "ENV" },
    { transferOrigins: [] },
    { accessCode: "bad key" },
    { address: "http://example.org" },
    { mirrors: [{ url: "http://example.org" }] },
  ]) {
    assert.equal(
      (
        await manage(standalone, {
          ...request,
          config: { ...request.config, ...extra },
        })
      ).status,
      400,
    );
  }
  assert.equal(starts, 2);
  const session = await manage(standalone, request);
  assert.equal(session.status, 200);
  assert.equal(session.body.firstBase, "private");
  assert.ok(!JSON.stringify(session.body).includes("private-key"));
  assert.deepEqual(secrets, ["private-key"]);
  assert.deepEqual(deployments, [
    { id: "alpha", directory: dir },
    { id: "beta", directory: dir },
  ]);
  assert.equal(
    (await manage(standalone, { action: "close", id: session.body.id })).status,
    200,
  );
  assert.deepEqual(await readdir(dir), ["knowledge.json"]);
  await assert.rejects(
    startTestServer({
      ...options,
      configuration: { provider: "mock", config: {} },
    }),
    { code: "INVALID_ARGUMENT" },
  );
  await save({ provider: "custom", implementation: "./untrusted.js" });
  await assert.rejects(loadKnowledgeConfiguration(configurationFile), {
    code: "INVALID_ARGUMENT",
  });
});
