import type {
  KnowledgeAttachmentStorage,
  KnowledgeAttachmentStorageFactory,
  KnowledgeAttachmentTransferProvider,
} from "@mewvis/knowledge-service";
import type { KnowledgeAttachmentStorage as PortStorage } from "@mewvis/knowledge-service/attachments";
import type { KnowledgeAttachmentStorageConfiguration } from "@mewvis/knowledge-service/configuration";

declare const factory: KnowledgeAttachmentStorageFactory;
declare const storage: KnowledgeAttachmentStorage;
const port: PortStorage = storage;
const config: KnowledgeAttachmentStorageConfiguration = {
  kind: "object-storage",
  storageId: "originals-v1",
  provider: "aliyun-oss",
  bucket: "originals",
  credentialRef: "object-store-secret",
};
void factory(config, {
  resolveCredential: async () => "resolved-by-caller",
  signal: new AbortController().signal,
});
const stored: Promise<{ sizeBytes: number; sha256: string }> = port.put({
  key: "service-generated-key",
  body: (async function* () {
    yield new Uint8Array([1, 2, 3]);
  })(),
  sizeBytes: 3,
  sha256: "a".repeat(64),
  mediaType: "application/octet-stream",
});
void stored;
void port.stat("service-generated-key");
void port.get("service-generated-key");
void port.delete("service-generated-key");
void port.probe();
void port.close();
declare const transfers: KnowledgeAttachmentTransferProvider;
void transfers.createUpload({
  key: "staging-key",
  fileName: "manual.pdf",
  mediaType: "application/pdf",
  sizeBytes: 128,
  sha256: "a".repeat(64),
  expiresAt: "2026-10-26T00:05:00.000Z",
});
void port.put({
  key: "service-generated-key",
  sizeBytes: 1,
  sha256: "a".repeat(64),
  mediaType: "text/plain",
  // @ts-expect-error Original bytes are streamed, never JSON/base64 or host paths.
  body: "/a/path",
});
// @ts-expect-error The adapter must return streaming bytes, not a local path or a public URL.
const wrongRead: ReturnType<KnowledgeAttachmentStorage["get"]> =
  Promise.resolve({ sizeBytes: 1, url: "file:///private" });
void wrongRead;

import {
  createProviderRegistry,
  createKnowledgeService,
  createKnowledgeSearchProvider,
} from "@mewvis/knowledge-service";
import { defineKnowledgeProvider } from "@mewvis/knowledge-sdk";
const implementation = defineKnowledgeProvider({
  serviceId: "library",
  handlers: {
    "bases.get"({ knowledgeBaseId }, { capabilities }) {
      return {
        id: knowledgeBaseId,
        state: "ready",
        name: "Library",
        capabilities,
      };
    },
    // @ts-expect-error A job handler must return a job, not a wire envelope.
    "jobs.get": () => ({ ok: true, value: "job" }),
    async "documents.get"(input) {
      // @ts-expect-error Document lookup cannot inspect identity or credentials.
      void input.subjectId;
      return {
        id: input.documentId,
        knowledgeBaseId: input.knowledgeBaseId,
        title: "title",
        text: "text",
        state: "ready",
      };
    },
  },
});
// @ts-expect-error Implementations must be registered before connecting.
void createKnowledgeService({ provider: "custom", implementation });
void createKnowledgeSearchProvider({
  serviceId: "raw",
  base: { id: "docs", name: "Docs" },
  maxResults: 5,
  async probe() {
    return { status: "ready", checkedAt: new Date().toISOString(), checks: [] };
  },
  async search() {
    return [];
  },
  ingestion: {
    async importFiles(batch, signal) {
      const body: Blob = batch.files[0]!.body;
      void fetch("https://example.invalid/index", {
        method: "POST",
        body,
        signal,
      });
      // @ts-expect-error Only the gateway uses temporary references.
      void batch.attachmentIds;
      const stamp = new Date().toISOString();
      return {
        id: "task",
        createdAt: stamp,
        updatedAt: stamp,
        state: "succeeded",
        progress: { processed: 1, total: 1, failed: 0, skipped: 0 },
      };
    },
  },
});

const registry = createProviderRegistry([
  {
    id: "catalog",
    name: "Catalog",
    credentialField: "key",
    configSchema: {
      type: "object",
      additionalProperties: false,
      properties: {
        key: { type: "string", writeOnly: true },
        dataset: { type: "integer" },
      },
    },
    async create(config, context) {
      void config.dataset;
      const credential: string | undefined = await context.credential?.();
      void credential;
      // @ts-expect-error The resolver only exposes the configured reference.
      await context.credential?.("other");
      // @ts-expect-error Factories cannot choose a reference.
      void context.resolveCredential;
      return implementation;
    },
  },
]);
void createKnowledgeService(
  { provider: "catalog", config: { dataset: 1 } },
  { registry },
);
void createKnowledgeService({
  provider: "builtin",
  // @ts-expect-error Deployment settings belong in config.
  storage: { kind: "sqlite", directory: "data" },
});
// @ts-expect-error New providers require a public descriptor and a schema.
registry.with({ id: "other", create: () => implementation });
import { parseKnowledgeProviderConfiguration } from "@mewvis/knowledge-service/configuration";
const connection = parseKnowledgeProviderConfiguration({
  provider: "builtin",
  config: { directory: "data" },
});
void createKnowledgeService(connection);
