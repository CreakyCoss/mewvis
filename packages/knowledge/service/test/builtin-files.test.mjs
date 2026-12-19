import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { startKnowledgeServer } from "@mewvis/knowledge-service/server";
import { builtinRegistry } from "./builtin.mjs";
import { waitJob } from "./helpers.mjs";

async function localConfiguration(t) {
  const directory = await mkdtemp(join(tmpdir(), "knowledge-parser-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  return { provider: "builtin", config: { directory } };
}
async function connect(t, app) {
  const knowledge = await Knowledge.connect({ endpoint: app.server.url });
  t.after(() => knowledge.close());
  const [saved] = await knowledge.connections.list();
  return knowledge.open(saved.id);
}
async function upload(
  client,
  knowledgeBaseId,
  text = "项目代号为葡萄。",
  name = "资料.txt",
) {
  const { id: attachmentId } = await client.attachments.upload({
    knowledgeBaseId,
    file: new File([text], name, { type: "text/plain" }),
  });
  return { knowledgeBaseId, attachmentId };
}
test("an injected parser controls accepted formats and supplies the indexed text", async (t) => {
  let calls = 0;
  const configuration = await localConfiguration(t);
  const app = await startKnowledgeServer({
    port: 0,
    configuration,
    serviceOptions: {
      registry: builtinRegistry({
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
      }),
    },
  });
  t.after(() => app.close());
  const client = await connect(t, app);
  t.after(() => client.close());
  const { id: knowledgeBaseId } = await client.bases.create({
    name: "第三方解析",
  });
  const denied = await upload(client, knowledgeBaseId);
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
  const ref = await upload(client, knowledgeBaseId, "input", "示例.data");
  assert.equal((await client.documents.preview(ref)).text, "预览");
  const job = await client.documents.importFiles({
    knowledgeBaseId,
    attachmentIds: [ref.attachmentId],
  });
  assert.equal((await waitJob(client, job)).state, "succeeded");
  const result = await client.search({
    knowledgeBaseIds: [knowledgeBaseId],
    query: "正式资料",
  });
  assert.equal(result.hits[0].text, "正式资料");
  assert.equal(result.hits[0].source.attachmentId, ref.attachmentId);
  assert.equal(calls, 2);
});

test("queued file jobs protect originals through restart, support cancellation and retain published text on failure", async (t) => {
  const configuration = await localConfiguration(t);
  const parser = {
    extensions: [".txt"],
    maxBatchBytes: 1024,
    parse: async () => new Promise(() => {}),
  };
  let app = await startKnowledgeServer({
    configuration,
    port: 0,
    serviceOptions: { registry: builtinRegistry({ fileParser: parser }) },
  });
  t.after(async () => {
    await app.close();
  });
  const base = await app.service.bases.create({ name: "restart" });
  const client = await connect(t, app);
  const ref = await upload(client, base.id);
  await client.close();
  const input = { knowledgeBaseId: base.id, attachmentIds: [ref.attachmentId] };
  const cancelled = await app.service.documents.importFiles(input);
  await app.service.jobs.cancel({
    knowledgeBaseId: base.id,
    jobId: cancelled.id,
  });
  assert.equal((await waitJob(app.service, cancelled)).state, "cancelled");
  const receipt = await app.service.documents.importFiles(input);
  await delay(15);
  await assert.rejects(app.service.attachments.delete(ref), {
    code: "CONFLICT",
  });
  await app.close();
  app = await startKnowledgeServer({ configuration, port: 0 });
  assert.equal((await waitJob(app.service, receipt)).state, "succeeded");
  const doc = (await app.service.documents.list({ knowledgeBaseId: base.id }))
    .items[0];
  const reopened = await connect(t, app);
  t.after(() => reopened.close());
  const bad = await upload(reopened, base.id, "invalid", "broken.pdf");
  const failed = await app.service.documents.importFiles({
    ...input,
    attachmentIds: [bad.attachmentId],
    replaceDocumentId: doc.id,
    duplicatePolicy: "replace",
  });
  assert.equal((await waitJob(app.service, failed)).state, "failed");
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
