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
  createKnowledgeAdapterRegistry,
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

const adapterRegistry = createKnowledgeAdapterRegistry([
  {
    id: "catalog",
    async create(context) {
      const credential: string | undefined = await context.credential?.();
      void credential;
      // @ts-expect-error The resolver only exposes the configured reference.
      await context.credential?.("other");
      // @ts-expect-error No database options or access grants in adapter context.
      void context.storage;
      return implementation;
    },
  },
]);
void createKnowledgeService(
  { provider: "adapter", adapter: "catalog", options: { dataset: 1 } },
  { adapterRegistry },
);

import {
  parseKnowledgeProviderConfiguration,
  type KnowledgeProviderConfiguration,
} from "@mewvis/knowledge-service/configuration";
const configuration: KnowledgeProviderConfiguration = {
  provider: "builtin",
  storage: { kind: "sqlite", directory: "/caller/owned/data" },
};
void parseKnowledgeProviderConfiguration(configuration);
void parseKnowledgeProviderConfiguration({
  provider: "builtin",
  storage: { kind: "sqlite", directory: "/caller/metadata" },
  attachmentStorage: {
    kind: "object-storage",
    storageId: "originals-v1",
    provider: "aliyun-oss",
    bucket: "originals",
    credentialRef: "oss-secret",
  },
} satisfies KnowledgeProviderConfiguration);
const invalidOriginals: KnowledgeProviderConfiguration = {
  provider: "mewvis",
  endpoint: "https://knowledge.example",
  // @ts-expect-error A delegated knowledge service owns its original-file storage.
  attachmentStorage: {
    kind: "local",
    storageId: "originals-v1",
    directory: "/caller/originals",
  },
};
void invalidOriginals;
const invalidConfig: KnowledgeProviderConfiguration = {
  provider: "mewvis",
  endpoint: "https://example.test",
  // @ts-expect-error A remote service owns its embedding configuration.
  embedding: {
    provider: "other",
    endpoint: "https://example.test",
    model: "m",
  },
};
void invalidConfig;
