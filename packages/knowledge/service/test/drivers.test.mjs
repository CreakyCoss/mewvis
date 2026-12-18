import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";
import {
  registry as defaults,
  createKnowledgeService,
  createProviderRegistry,
  createServiceSDK,
} from "@mewvis/knowledge-service";
import { waitJob } from "./helpers.mjs";

const file = new File(["Orchid research"], "orchid.txt", {
  type: "text/plain",
});

test("the service SDK discovers implementations and uploads, searches and downloads without HTTP or UI", async (t) => {
  const sdk = createServiceSDK();
  assert.deepEqual(
    sdk.listProviders().map((d) => d.id),
    defaults.ids,
  );
  for (const id of ["builtin", "http-search", "mewvis", "mock", "weknora"])
    assert.equal(sdk.getProvider(id).id, id);
  const directory = await mkdtemp(join(tmpdir(), "kb-sdk-"));
  const kb = await sdk.connect({ provider: "builtin", config: { directory } });
  t.after(async () => {
    await kb.close();
    await rm(directory, { recursive: true, force: true });
  });
  const { id: knowledgeBaseId } = await kb.bases.create({ name: "SDK" });
  const receipt = await kb.documents.upload({ knowledgeBaseId, files: [file] });
  assert.equal((await waitJob(kb, receipt)).state, "succeeded");
  const hits = await kb.search({
    knowledgeBaseIds: [knowledgeBaseId],
    query: "Orchid",
  });
  assert.equal(hits.hits.length, 1);
  const original = (await kb.attachments.list({ knowledgeBaseId })).items[0];
  const data = await kb.attachments.download({
    knowledgeBaseId,
    attachmentId: original.id,
  });
  assert.equal(new TextDecoder().decode(data.bytes), await file.text());
  assert.equal(data.fileName, file.name);
});

test("builtin has identical file capabilities through the SDK and direct service entry", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "kb-defaults-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const files of [true, false]) {
    const config = {
      directory: join(root, String(files)),
      ...(files ? {} : { files: false }),
    };
    const input = { provider: "builtin", config };
    const direct = await createKnowledgeService(input);
    let methods;
    try {
      methods = (await direct.service.describe()).capabilities.methods;
      assert.equal(methods.includes("attachments.createUpload"), files);
      assert.equal(methods.includes("documents.preview"), files);
    } finally {
      await direct.close();
    }
    const kb = await createServiceSDK().connect(input);
    try {
      assert.deepEqual(
        (await kb.service.describe()).capabilities.methods,
        methods,
      );
    } finally {
      await kb.close();
    }
  }
});

const settings = {
  endpoint: "https://example.org/api/v1",
  apiKey: "test-key",
  baseId: "selected",
};
test("WeKnora limits every request to one library and enables multipart uploads explicitly", async (t) => {
  const requests = [];
  let duplicate = false;
  let foreign = false;
  const sdk = createServiceSDK({
    fetch: async (url, init) => {
      assert.equal(new Headers(init.headers).get("X-API-Key"), settings.apiKey);
      assert.equal(init.redirect, "error");
      const { pathname } = new URL(url);
      requests.push(pathname);
      let data;
      const record = {
        knowledge_base_id: foreign ? "other" : "selected",
        id: "job-1",
      };
      switch (pathname) {
        case "/api/v1/knowledge-bases/selected":
          data = { id: "selected", name: "Orchid" };
          break;
        case "/api/v1/knowledge-search":
          assert.deepEqual(JSON.parse(init.body), {
            query: "Orchid",
            knowledge_base_ids: ["selected"],
          });
          data = [
            {
              ...record,
              knowledge_id: "doc",
              knowledge_title: "Guide",
              content: "Orchid research",
            },
          ];
          break;
        case "/api/v1/knowledge-bases/selected/knowledge/file":
          assert.equal(init.method, "POST");
          assert.equal(await init.body.get("file").text(), await file.text());
          data = { ...record, parse_status: "pending" };
          if (duplicate)
            return Response.json({ success: false, data }, { status: 409 });
          break;
        case "/api/v1/knowledge/job-1":
          data = { ...record, parse_status: "completed" };
          break;
        default:
          assert.fail("unexpected request");
      }
      return Response.json({ success: true, data });
    },
  });
  const provider = "weknora";
  const knowledgeBaseId = "selected";
  const query = { knowledgeBaseIds: [knowledgeBaseId], query: "Orchid" };
  const batch = { knowledgeBaseId, files: [file] };
  await assert.rejects(
    sdk.connect({ provider, config: { ...settings, apiKey: "" } }),
    { code: "INVALID_ARGUMENT" },
  );
  assert.deepEqual(requests, []);
  const reader = await sdk.connect({ provider, config: settings });
  t.after(() => reader.close());
  assert.equal(
    (await reader.search(query)).hits[0].knowledgeBaseId,
    knowledgeBaseId,
  );
  await assert.rejects(reader.documents.upload(batch), {
    code: "NOT_SUPPORTED",
  });
  const writer = await sdk.connect({
    provider,
    config: { ...settings, allowImport: true },
  });
  t.after(() => writer.close());
  await assert.rejects(
    writer.documents.upload({ ...batch, files: [file, file] }),
    { code: "INVALID_ARGUMENT" },
  );
  const receipt = await writer.documents.upload(batch);
  assert.equal(receipt.state, "queued");
  assert.equal((await waitJob(writer, receipt)).state, "succeeded");
  duplicate = true;
  const skipped = await writer.documents.upload({
    ...batch,
    duplicatePolicy: "skip",
  });
  assert.equal(skipped.progress.skipped, 1);
  foreign = true;
  await assert.rejects(
    writer.jobs.get({ knowledgeBaseId, jobId: receipt.id }),
    { code: "INVALID_RESPONSE" },
  );
  await assert.rejects(reader.search(query), { code: "INVALID_RESPONSE" });
});

test("a named adapter exposes its own fields to the SDK and isolates its credential", async () => {
  let seen;
  const registry = createProviderRegistry([
    {
      id: "team.catalog",
      name: "Team",
      credentialField: "apiKey",
      configSchema: {
        type: "object",
        additionalProperties: false,
        required: ["category", "apiKey"],
        properties: {
          category: { type: "string", enum: ["team", "public"] },
          apiKey: { type: "string", writeOnly: true },
        },
      },
      async create(options, { credential }) {
        seen = { options, key: await credential() };
        return defineKnowledgeProvider({ serviceId: "custom", handlers: {} });
      },
    },
  ]);
  const sdk = createServiceSDK({ registry });
  const provider = "team.catalog";
  assert.throws(() => createServiceSDK().getProvider(provider), {
    code: "NOT_SUPPORTED",
  });
  const kb = await sdk.connect({
    provider,
    config: { category: "team", apiKey: "private" },
  });
  try {
    assert.deepEqual(seen, { options: { category: "team" }, key: "private" });
    assert.equal((await kb.service.describe()).serviceId, "custom");
    assert.ok(!JSON.stringify(sdk.listProviders()).includes("private"));
  } finally {
    await kb.close();
  }
});
