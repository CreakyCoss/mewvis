import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import {
  createKnowledgeConnection,
  createHttpProvider,
} from "@mewvis/knowledge-sdk";

export const contents = "差旅报销需要在七天内提交申请。";
export const file = () =>
  new File([contents], "资料.txt", { type: "text/plain" });

export function connect(endpoint) {
  const headers = () => ({ authorization: "Bearer host-secret" });
  const calls = new Set();
  const provider = createHttpProvider({ endpoint, headers });
  const client = createKnowledgeConnection(
    {
      ...provider,
      transport: {
        version: provider.transport.version,
        async request(input, options) {
          const result = await provider.transport.request(input, options);
          if (result.ok) calls.add(input.method);
          return result;
        },
      },
    },
    { timeoutMs: 5000 },
  );
  const files = {
    uploadFile: (file, signal, base) =>
      client.attachments.upload({ knowledgeBaseId: base.id, file }, { signal }),
    readOriginal: client.attachments.download,
  };
  return { client, files, calls };
}

// Run on disposable test data only. Neither provider names nor implementation handles enter the suite.
export async function verifyContract(endpoint) {
  const { client, files, calls } = connect(endpoint);
  const description = await client.service.describe();
  assert.deepEqual(Object.keys(description).sort(), [
    "capabilities",
    "protocolVersion",
    "serviceId",
  ]);
  assert.equal(description.protocolVersion, 2);
  const methods = new Set(description.capabilities.methods);
  const has = (method) => methods.has(method);
  const health = await client.service.probe();
  assert.notEqual(health.status, "unavailable");
  assert.doesNotMatch(
    JSON.stringify(health),
    /sqlite|fts5|local-originals|HTTP HEAD/i,
  );
  const created =
    has("bases.create") && (await client.bases.create({ name: "contract" }));
  const base = (await client.bases.list()).items[0];
  if (created) assert.equal(created.id, base.id);
  const scope = { knowledgeBaseId: base.id };
  if (has("bases.get"))
    assert.equal((await client.bases.get(scope)).id, base.id);
  if (has("bases.update"))
    assert.equal(
      (await client.bases.update({ ...scope, patch: { name: "renamed" } }))
        .name,
      "renamed",
    );

  async function done(receipt) {
    let job = await receipt;
    const ref = { ...scope, jobId: job.id };
    if (has("jobs.get")) {
      for (let i = 0; i < 150; i++) {
        job = await client.jobs.get(ref);
        if (!["queued", "running", "cancelling"].includes(job.state)) break;
        await delay(15);
      }
    }
    assert.equal(job.state, "succeeded", JSON.stringify(job.error));
    return job;
  }
  if (has("documents.import")) {
    const params = {
      ...scope,
      documents: [
        { title: "手册", externalId: "manual", text: "申请审批流程。" },
      ],
    };
    const options = description.capabilities.idempotency
      ? { idempotencyKey: "text-1" }
      : {};
    const job = await done(client.documents.import(params, options));
    if (options.idempotencyKey)
      assert.equal((await client.documents.import(params, options)).id, job.id);
    if (has("jobs.cancel"))
      assert.equal(
        (await client.jobs.cancel({ ...scope, jobId: job.id })).state,
        "succeeded",
      );
  } else
    await assert.rejects(
      client.documents.import({
        ...scope,
        documents: [{ title: "t", text: "text" }],
      }),
      { code: "NOT_SUPPORTED" },
    );

  const signal = new AbortController().signal;
  const upload = async (value) => {
    const attachment = await files.uploadFile(value, signal, base);
    assert.equal(attachment.state, "ready");
    return { ...scope, attachmentId: attachment.id };
  };
  if (has("attachments.abortUpload")) {
    const unused = await client.attachments.createUpload({
      ...scope,
      fileName: "unused.txt",
      mediaType: "text/plain",
      sizeBytes: 10,
      sha256: "a".repeat(64),
    });
    await client.attachments.abortUpload({
      ...scope,
      attachmentId: unused.attachment.id,
    });
  }
  if (has("attachments.delete")) {
    const unused = await upload(
      new File(["discard"], "discard.txt", { type: "text/plain" }),
    );
    await client.attachments.delete(unused);
  }
  if (has("documents.importFiles")) {
    const ref = await upload(file());
    if (has("attachments.list"))
      assert(
        (await client.attachments.list(scope)).items.some(
          (item) => item.id === ref.attachmentId,
        ),
      );
    if (has("attachments.createDownload")) {
      const original = await files.readOriginal(ref);
      assert.equal(new TextDecoder().decode(original.bytes), contents);
    }
    if (has("documents.preview"))
      assert.equal((await client.documents.preview(ref)).text, contents);
    await done(
      client.documents.importFiles({
        ...scope,
        attachmentIds: [ref.attachmentId],
      }),
    );
  }
  if (has("jobs.list")) assert((await client.jobs.list(scope)).items.length);
  const search = () =>
    client.search({ knowledgeBaseIds: [base.id], query: "报销", limit: 1 });
  const result = await search();
  assert.equal(result.diagnostics.status, "complete");
  assert.equal(result.hits.length, 1);
  const [hit] = result.hits;
  assert.equal(hit.knowledgeBaseId, base.id);
  assert.match(hit.text, /报销/);
  if (has("documents.list")) {
    const docs = await client.documents.list(scope);
    assert(docs.items.some((doc) => doc.id === hit.documentId));
    const doc = { ...scope, documentId: hit.documentId };
    if (has("documents.get")) {
      const detail = await client.documents.get(doc);
      assert.equal(detail.text, contents);
      if (has("documents.reparse")) assert.equal(detail.canReparse, true);
    }
    if (has("documents.reparse")) await done(client.documents.reparse(doc));
    if (has("chunks.list")) {
      const chunk = (await client.chunks.list(doc)).items[0];
      if (has("chunks.get"))
        assert.equal(
          (await client.chunks.get({ ...doc, chunkId: chunk.id })).text,
          chunk.text,
        );
    }
    const selection = { ...scope, documentIds: [doc.documentId] };
    if (has("documents.reindex"))
      await done(client.documents.reindex(selection));
    if (has("bases.reindex")) await done(client.bases.reindex(scope));
    if (has("documents.delete")) {
      await done(client.documents.delete(selection));
      assert.deepEqual((await search()).hits, []);
    }
  }
  if (has("bases.delete")) await done(client.bases.delete(scope));
  assert.deepEqual(
    calls,
    methods,
    "Every advertised operation must succeed and no undeclared operation may be required",
  );
  return methods;
}
