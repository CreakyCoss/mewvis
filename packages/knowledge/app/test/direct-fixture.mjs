import { createServer } from "node:http";
import { once } from "node:events";
import { createHash, randomUUID } from "node:crypto";
import { KnowledgeError } from "@mewvis/knowledge-sdk";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";

export async function listen(t, handler) {
  const server = createServer(handler);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(
    () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections();
      }),
  );
  return "http://127.0.0.1:" + server.address().port;
}

// Independent object host. No /api/knowledge/files, host database, parser or embedding.
export async function objectStore(t, { exposeOriginal = false } = {}) {
  const stored = new Map(),
    grants = new Map();
  const state = { requests: [], aborted: 0 };
  const origin = await listen(t, async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method === "OPTIONS") {
      res.setHeader("Access-Control-Allow-Methods", "PUT, GET");
      res.setHeader(
        "Access-Control-Allow-Headers",
        "content-type, x-signed-token",
      );
      return res.writeHead(204).end();
    }
    state.requests.push({ method: req.method, headers: req.headers });
    const key = req.headers["x-signed-token"];
    const grant = grants.get(key);
    if (
      !grant ||
      grant.method !== req.method ||
      req.url !== "/file?signature=" + key
    )
      return res.writeHead(403).end();
    grants.delete(key);
    if (state.redirect)
      return res.writeHead(307, { location: "/forbidden" }).end();
    if (state.reject) return res.writeHead(401).end("private storage response");
    const record = stored.get(grant.id);
    if (req.method === "PUT") {
      const parts = [];
      for await (const chunk of req) parts.push(chunk);
      record.body = Buffer.concat(parts);
      res.writeHead(204).end();
    } else
      res.end(state.corrupt ? Buffer.alloc(record.body.length) : record.body);
  });
  const sign = (id, method) => {
    const key = randomUUID();
    grants.set(key, { id, method });
    return {
      kind: "http",
      url: (state.originOverride ?? origin) + "/file?signature=" + key,
      headers: { "x-signed-token": key },
      method,
      expiresAt: new Date(
        Date.now() + (state.expired ? -1000 : 60_000),
      ).toISOString(),
    };
  };
  function create() {
    const stamp = new Date().toISOString();
    const job = {
      knowledgeBaseId: "team",
      id: "job",
      kind: "import",
      createdAt: stamp,
      updatedAt: stamp,
      progress: { processed: 0, failed: 0, skipped: 0, total: 1 },
    };
    const doc = {
      id: "manual",
      knowledgeBaseId: "team",
      title: "archive",
      state: "ready",
    };
    let published, original;
    function publish(id) {
      original = id;
      published = stored.get(id).body.toString();
      return { ...job, state: "queued" };
    }
    return defineKnowledgeProvider({
      serviceId: "signed-files",
      handlers: {
        "service.probe"() {
          return {
            status: "ready",
            checkedAt: stamp,
            checks: [{ name: "service", status: "ok" }],
          };
        },
        "bases.list"(_, { capabilities }) {
          return {
            items: [{ id: "team", name: "team", state: "ready", capabilities }],
            nextCursor: null,
          };
        },
        "attachments.createUpload"(params) {
          const id = randomUUID();
          const attachment = {
            ...params,
            id,
            state: "pending",
            createdAt: stamp,
            updatedAt: stamp,
          };
          stored.set(id, { attachment });
          return { attachment, transfer: sign(id, "PUT") };
        },
        "attachments.completeUpload"({ attachmentId }) {
          const { attachment, body } = stored.get(attachmentId);
          if (
            body?.length !== attachment.sizeBytes ||
            createHash("sha256").update(body).digest("hex") !==
              attachment.sha256
          )
            throw new KnowledgeError({
              code: "INVALID_ARGUMENT",
              message: "Bad upload",
            });
          attachment.state = "ready";
          return attachment;
        },
        "attachments.abortUpload"(ref) {
          stored.delete(ref.attachmentId);
          state.aborted++;
          return { ...ref, aborted: true };
        },
        "attachments.delete"(ref) {
          stored.delete(ref.attachmentId);
          return { ...ref, deleted: true };
        },
        "attachments.get"({ attachmentId }) {
          return stored.get(attachmentId).attachment;
        },
        "attachments.createDownload"(ref) {
          return { ...ref, transfer: sign(ref.attachmentId, "GET") };
        },
        "documents.preview"(ref) {
          return {
            ...ref,
            title: "archive",
            text: stored.get(ref.attachmentId).body.toString(),
            warnings: ["verified"],
          };
        },
        "documents.importFiles"({ attachmentIds }) {
          return publish(attachmentIds[0]);
        },
        "documents.list"() {
          return { items: published ? [doc] : [], nextCursor: null };
        },
        "documents.get"() {
          return {
            ...doc,
            text: published,
            canReparse: true,
            ...(exposeOriginal ? { source: { attachmentId: original } } : {}),
          };
        },
        "documents.reparse"({ documentId }) {
          if (documentId !== doc.id)
            throw new KnowledgeError({
              code: "NOT_FOUND",
              message: "Missing document",
            });
          state.reparsed = true;
          return publish(original);
        },
        "jobs.get"() {
          return {
            ...job,
            state: "succeeded",
            progress: { ...job.progress, processed: 1 },
          };
        },
        search({ query }) {
          return {
            hits: published?.includes(query)
              ? [
                  {
                    id: "snippet",
                    documentId: doc.id,
                    knowledgeBaseId: "team",
                    title: "archive",
                    text: published,
                  },
                ]
              : [],
            diagnostics: {
              status: "complete",
              elapsedMs: 0,
              targets: [{ knowledgeBaseId: "team", status: "ok" }],
              warnings: [],
            },
          };
        },
      },
    });
  }
  return { origin, state, create };
}
