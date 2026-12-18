import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createKnowledgeAdapterRegistry,
  createKnowledgeSearchProvider,
} from "@mewvis/knowledge-service";
import { KNOWLEDGE_METHODS } from "@mewvis/knowledge-sdk";
import { startTestServer } from "./server.mjs";
import { connect, contents, file, verifyContract } from "./contract.mjs";
import { listen, objectStore } from "./direct-fixture.mjs";

async function open(t, configuration, overrides = {}) {
  const app = await startTestServer({
    configuration,
    port: 0,
    web: false,
    token: "host-secret",
    ...overrides,
  });
  t.after(() => app.close());
  return app.server.rpcEndpoint;
}
async function builtin(t) {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-contract-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return open(t, {
    provider: "builtin",
    storage: { kind: "sqlite", directory },
  });
}
function proxy(t, endpoint, transferOrigins = []) {
  return open(
    t,
    {
      provider: "mewvis",
      endpoint,
      credentialRef: "upstream",
      transferOrigins,
    },
    { serviceOptions: { resolveCredential: () => "host-secret" } },
  );
}
async function directApp(t, store, overrides = {}) {
  const adapterRegistry = createKnowledgeAdapterRegistry([
    { id: "objects", create: store.create },
  ]);
  return open(
    t,
    {
      provider: "adapter",
      adapter: "objects",
      transferOrigins: [store.origin],
    },
    { serviceOptions: { adapterRegistry }, ...overrides },
  );
}
const fixtures = {
  builtin,
  async forwarded(t) {
    return proxy(t, await builtin(t));
  },
  mock: (t) => open(t, { provider: "mock" }),
  async "http-search"(t) {
    const endpoint = await listen(t, async (req, res) => {
      if (req.method === "HEAD") return res.end();
      const parts = [];
      for await (const chunk of req) parts.push(chunk);
      const { query } = JSON.parse(Buffer.concat(parts).toString());
      res.end(
        JSON.stringify({
          hits: contents.includes(query)
            ? [{ title: "result", text: contents }]
            : [],
        }),
      );
    });
    return open(t, {
      provider: "adapter",
      adapter: "http-search",
      endpoint,
      options: { serviceId: "external", baseId: "team", baseName: "team" },
    });
  },
  async custom(t) {
    let text;
    const implementation = createKnowledgeSearchProvider({
      serviceId: "local",
      base: { id: "team", name: "team" },
      maxResults: 5,
      async probe() {
        return {
          status: "ready",
          checkedAt: new Date().toISOString(),
          checks: [{ name: "service", status: "ok" }],
        };
      },
      ingestion: {
        async importFiles({ files }) {
          text = await files[0].body.text();
          const stamp = new Date().toISOString();
          return {
            id: "receipt",
            state: "succeeded",
            createdAt: stamp,
            updatedAt: stamp,
            progress: { processed: 1, total: 1, failed: 0, skipped: 0 },
          };
        },
      },
      async search(query) {
        return text?.includes(query) ? [{ title: "manual", text }] : [];
      },
    });
    return open(t, { provider: "custom", implementation });
  },
  async "direct HTTP"(t) {
    return directApp(t, await objectStore(t));
  },
  async "forwarded direct HTTP"(t) {
    const store = await objectStore(t, { exposeOriginal: true });
    return proxy(t, await directApp(t, store), [store.origin]);
  },
};
for (const [name, setup] of Object.entries(fixtures)) {
  test("v2 public contract: " + name, async (t) => {
    const methods = await verifyContract(await setup(t));
    if (name === "builtin" || name === "forwarded")
      assert.deepEqual(methods, new Set(KNOWLEDGE_METHODS));
  });
}

test("signed bytes bypass host credentials, use exact origins, never follow redirects and verify originals", async (t) => {
  const store = await objectStore(t);
  const endpoint = await directApp(t, store, { web: true });
  const page = await fetch(new URL("/", endpoint));
  const policy = page.headers.get("content-security-policy");
  assert.equal(
    policy
      .split(";")
      .find((part) => part.includes("connect-src"))
      .trim(),
    "connect-src 'self' blob: " + store.origin,
  );
  await page.body.cancel();
  const { client, files } = connect(endpoint);
  const [base] = (await client.bases.list()).items;
  const upload = () =>
    files.uploadFile(file(), new AbortController().signal, base);
  store.state.originOverride = "https://unexpected.example";
  await assert.rejects(upload(), { code: "PERMISSION_DENIED" });
  delete store.state.originOverride;
  store.state.expired = true;
  await assert.rejects(upload(), { code: "INVALID_RESPONSE" });
  store.state.expired = false;
  const denied = connect(await proxy(t, endpoint));
  await assert.rejects(
    denied.files.uploadFile(file(), new AbortController().signal, base),
    { code: "PERMISSION_DENIED" },
  );
  assert.equal(store.state.requests.length, 0);
  for (const key of ["redirect", "reject"]) {
    store.state[key] = true;
    await assert.rejects(
      upload(),
      (err) =>
        !err.message.includes("signature") && !err.message.includes("private"),
    );
    store.state[key] = false;
  }
  assert.equal(store.state.aborted, 2);
  const attachment = await upload();
  const ref = { knowledgeBaseId: base.id, attachmentId: attachment.id };
  assert.deepEqual((await client.documents.preview(ref)).warnings, [
    "verified",
  ]);
  store.state.corrupt = true;
  await assert.rejects(files.readOriginal(ref), /校验失败/);
  store.state.corrupt = false;
  assert.equal(
    new TextDecoder().decode((await files.readOriginal(ref)).bytes),
    contents,
  );
  assert.deepEqual(
    store.state.requests.map((item) => item.method),
    ["PUT", "PUT", "PUT", "GET", "GET"],
  );
  for (const { headers } of store.state.requests) {
    assert(headers["x-signed-token"]);
    for (const key of [
      "authorization",
      "cookie",
      "referer",
      "x-knowledge-transfer",
      "x-knowledge-connection",
      "x-knowledge-forwarded",
    ])
      assert.equal(headers[key], undefined);
  }
});

test("a file can replace and reparse the same document without an external ID", async (t) => {
  const { client, files } = connect(await builtin(t));
  const base = await client.bases.create({ name: "documents" });
  const scope = { knowledgeBaseId: base.id };
  const wait = async (receipt) => {
    let job = await receipt;
    for (let i = 0; i < 150 && ["queued", "running"].includes(job.state); i++) {
      await new Promise((resolve) => setTimeout(resolve, 15));
      job = await client.jobs.get({ ...scope, jobId: job.id });
    }
    assert.equal(job.state, "succeeded");
  };
  await wait(
    client.documents.import({
      ...scope,
      documents: [{ title: "original", text: "text" }],
    }),
  );
  const [doc] = (await client.documents.list(scope)).items;
  assert.equal(doc.externalId, undefined);
  const ref = { ...scope, documentId: doc.id };
  assert.equal((await client.documents.get(ref)).canReparse, false);
  const attachment = await files.uploadFile(
    file(),
    new AbortController().signal,
    base,
  );
  await wait(
    client.documents.importFiles({
      ...scope,
      attachmentIds: [attachment.id],
      duplicatePolicy: "replace",
      replaceDocumentId: doc.id,
    }),
  );
  assert.equal((await client.documents.get(ref)).canReparse, true);
  await wait(client.documents.reparse(ref));
  const replaced = await client.documents.get(ref);
  assert.equal(replaced.text, contents);
  assert.equal(replaced.externalId, undefined);
  assert.equal((await client.documents.list(scope)).items.length, 1);
});
