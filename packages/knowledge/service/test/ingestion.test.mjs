import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createKnowledgeClient } from "@mewvis/knowledge-sdk";
import {
  createKnowledgeService,
  createKnowledgeSearchProvider,
} from "@mewvis/knowledge-service";

const base = { knowledgeBaseId: "manual" };
const file = {
  ...base,
  fileName: "scan.RAW",
  mediaType: "application/octet-stream",
  sizeBytes: 3,
  sha256: createHash("sha256").update("abc").digest("hex"),
};
function task(state = "succeeded", id = "task") {
  const time = new Date().toISOString();
  return {
    id,
    state,
    createdAt: time,
    updatedAt: time,
    progress: {
      total: 1,
      processed: state === "succeeded" ? 1 : 0,
      skipped: 0,
      failed: 0,
    },
  };
}
async function setup(t, options = {}) {
  const implementation = createKnowledgeSearchProvider({
    serviceId: "manual-service",
    base: { id: base.knowledgeBaseId, name: "Manual" },
    maxResults: 10,
    async probe() {
      return {
        status: "ready",
        checkedAt: new Date().toISOString(),
        checks: [],
      };
    },
    async search() {
      return [];
    },
    ingestion: {
      extensions: [".raw"],
      maxStagedBytes: 6,
      async importFiles() {
        return task();
      },
      ...options,
    },
  });
  const service = await createKnowledgeService({
    provider: "custom",
    implementation,
  });
  t.after(() => service.close());
  function user(subjectId) {
    const access = { subjectId };
    const client = createKnowledgeClient(service.createTransport(access));
    const gateway = service.createAttachmentGateway(access);
    async function upload(content = "abc") {
      const { attachment, transfer } =
        await client.attachments.createUpload(file);
      const ref = { ...base, attachmentId: attachment.id };
      const input = { ...base, attachmentIds: [ref.attachmentId] };
      const put = () =>
        gateway.upload(transfer.token, [
          Buffer.from(content.slice(0, 1)),
          Buffer.from(content.slice(1)),
        ]);
      return { ref, input, put, token: transfer.token };
    }
    return { client, gateway, upload };
  }
  return { user, service };
}

test("file staging is scoped to the uploader, digest verified and consumed exactly once", async (t) => {
  const calls = [];
  const { user } = await setup(t, {
    async preview(file) {
      return {
        title: file.fileName,
        text: await file.body.text(),
        raw: "private",
      };
    },
    async importFiles(batch, signal) {
      calls.push({ batch, signal });
      return task();
    },
  });
  const a = user("alice"),
    b = user("bob");
  const { input, ref, token, put } = await a.upload();
  assert.notEqual(token, ref.attachmentId);
  await assert.rejects(b.gateway.upload(token, [Buffer.from("abc")]), {
    code: "PERMISSION_DENIED",
  });
  await assert.rejects(a.client.attachments.completeUpload(ref), {
    code: "NOT_READY",
  });
  await put();
  await assert.rejects(put(), { code: "PERMISSION_DENIED" });
  await assert.rejects(b.client.attachments.completeUpload(ref), {
    code: "NOT_FOUND",
  });
  await assert.rejects(a.client.documents.importFiles(input), {
    code: "NOT_READY",
  });
  await user("alice").client.attachments.completeUpload(ref);
  await assert.rejects(b.client.documents.preview(ref), { code: "NOT_FOUND" });
  await assert.rejects(b.client.attachments.delete(ref), { code: "NOT_FOUND" });
  await assert.rejects(b.client.documents.importFiles(input), {
    code: "NOT_FOUND",
  });
  await assert.rejects(
    a.client.documents.importFiles({ ...input, knowledgeBaseId: "other" }),
    { code: "NOT_FOUND" },
  );
  await assert.rejects(
    a.client.documents.importFiles(input, { idempotencyKey: "unused" }),
    { code: "NOT_SUPPORTED" },
  );
  assert.deepEqual(await a.client.documents.preview(ref), {
    ...ref,
    title: file.fileName,
    text: "abc",
  });
  assert.equal(calls.length, 0);
  const policy = { duplicatePolicy: "replace", replaceDocumentId: "doc" };
  const job = await a.client.documents.importFiles({ ...input, ...policy });
  assert.equal(job.kind, "import");
  assert.equal(job.knowledgeBaseId, base.knowledgeBaseId);
  assert.equal(calls.length, 1);
  const { files, ...received } = calls[0].batch;
  assert.deepEqual(received, policy);
  assert.equal(await files[0].body.text(), "abc");
  assert.equal(files[0].sha256, file.sha256);
  assert(calls[0].signal instanceof AbortSignal);
  await assert.rejects(a.client.documents.importFiles(input), {
    code: "NOT_FOUND",
  });
  await assert.rejects(a.client.documents.preview(ref), { code: "NOT_FOUND" });
  await assert.rejects(a.client.jobs.get({ ...base, jobId: "task" }), {
    code: "NOT_SUPPORTED",
  });
});

test("bad bytes, aborted uploads and unused files release reservations, with bounded batch size", async (t) => {
  const { user } = await setup(t, { maxBatchBytes: 5 });
  const { client, upload } = user("a");
  const caps = (await client.service.describe()).capabilities;
  assert.equal(caps.limits.maxBatchBytes, 5);
  assert.equal(caps.limits.maxAttachmentBytes, 5);
  assert.deepEqual(caps.fileExtensions, [".raw"]);
  assert(!caps.methods.includes("documents.preview"));
  assert(!caps.methods.includes("attachments.createDownload"));
  await assert.rejects(
    client.attachments.createUpload({ ...file, fileName: "doc.pdf" }),
    { code: "NOT_SUPPORTED" },
  );
  await assert.rejects(
    client.attachments.createUpload({ ...file, sizeBytes: 6 }),
    { code: "INVALID_ARGUMENT" },
  );
  for (const content of ["xyz", "abcd", "ab"]) {
    const bad = await upload(content);
    await assert.rejects(bad.put(), { code: "INVALID_ARGUMENT" });
    await assert.rejects(client.attachments.completeUpload(bad.ref), {
      code: "NOT_FOUND",
    });
  }
  const one = await upload(),
    two = await upload();
  await assert.rejects(upload(), { code: "RATE_LIMITED" });
  for (const item of [one, two]) {
    await item.put();
    await client.attachments.completeUpload(item.ref);
  }
  await assert.rejects(
    client.documents.importFiles({
      ...base,
      attachmentIds: [one.ref.attachmentId, two.ref.attachmentId],
    }),
    { code: "INVALID_ARGUMENT" },
  );
  await client.attachments.delete(one.ref);
  const pending = await upload();
  await client.attachments.abortUpload(pending.ref);
  await assert.rejects(pending.put(), { code: "NOT_FOUND" });
  await client.documents.importFiles(two.input);
  await upload();
});

test("imports lock the entire batch and release it for retry after provider failures or invalid receipts", async (t) => {
  const started = Promise.withResolvers(),
    finish = Promise.withResolvers();
  let count = 0;
  const { user } = await setup(t, {
    async importFiles() {
      count++;
      if (count === 1) {
        started.resolve();
        await finish.promise;
        throw Error("sensitive detail");
      }
      return count === 2 ? task("queued") : task();
    },
  });
  const { client, upload } = user("a");
  const { ref, input, put } = await upload();
  await put();
  await client.attachments.completeUpload(ref);
  const first = client.documents.importFiles(input);
  await started.promise;
  await assert.rejects(client.documents.importFiles(input), {
    code: "CONFLICT",
  });
  await assert.rejects(client.attachments.delete(ref), { code: "CONFLICT" });
  finish.resolve();
  await assert.rejects(first, {
    code: "TRANSPORT_ERROR",
    message: "Provider request failed",
  });
  await assert.rejects(client.documents.importFiles(input), {
    code: "INVALID_RESPONSE",
  });
  assert.equal((await client.documents.importFiles(input)).state, "succeeded");
  assert.equal(count, 3);
});

test("expired and cancelled uploads release memory and service close interrupts a pending import", async (t) => {
  t.mock.timers.enable({ apis: ["Date", "setTimeout"], now: Date.now() });
  let aborted = false;
  const started = Promise.withResolvers();
  const { user, service } = await setup(t, {
    expiryMs: 100,
    maxStagedBytes: 3,
    async importFiles(_, signal) {
      started.resolve();
      return new Promise((_, reject) =>
        signal.addEventListener(
          "abort",
          () => {
            aborted = true;
            reject(new Error("shutdown"));
          },
          { once: true },
        ),
      );
    },
  });
  const { client, upload } = user("a");
  const stale = await upload();
  await stale.put();
  await client.attachments.completeUpload(stale.ref);
  t.mock.timers.tick(101);
  await assert.rejects(client.documents.importFiles(stale.input), {
    code: "NOT_FOUND",
  });
  const current = await upload();
  await current.put();
  await client.attachments.completeUpload(current.ref);
  const op = client.documents.importFiles(current.input);
  await started.promise;
  await service.close();
  await assert.rejects(op, { code: "UNAVAILABLE" });
  assert(aborted);
});

test("job lookup and cancellation use the provider identity and enforce scoped results", async (t) => {
  const { user } = await setup(t, {
    async importFiles() {
      return task("queued");
    },
    async getJob() {
      return task("running");
    },
    async cancelJob(id) {
      return task("cancelled", id);
    },
  });
  const { client, upload } = user("a");
  const { ref, input, put } = await upload();
  await put();
  await client.attachments.completeUpload(ref);
  const receipt = await client.documents.importFiles(input);
  const job = { ...base, jobId: receipt.id };
  assert.equal((await client.jobs.get(job)).state, "running");
  await assert.rejects(client.jobs.get({ ...job, jobId: "different" }), {
    code: "INVALID_RESPONSE",
  });
  await assert.rejects(
    client.jobs.cancel({ ...job, knowledgeBaseId: "different" }),
    { code: "NOT_FOUND" },
  );
  assert.equal((await client.jobs.cancel(job)).state, "cancelled");
});
