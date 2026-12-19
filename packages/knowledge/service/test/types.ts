import {
  type KnowledgeServiceOptions,
  type ProviderContext,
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

// The shared API must be independent of any implementation's storage or parser.
type NoInternalFields<T extends never> = T;
type PrivateKeys =
  | "resources"
  | "embedding"
  | "fileParser"
  | "limits"
  | "chunking"
  | "attachments";
export type CheckOptions = NoInternalFields<
  Extract<keyof KnowledgeServiceOptions, PrivateKeys>
>;
export type CheckContext = NoInternalFields<
  Extract<keyof ProviderContext, PrivateKeys>
>;
import type * as Service from "@mewvis/knowledge-service";
// @ts-expect-error Attachment storage belongs to the selected implementation.
type Storage = Service.KnowledgeAttachmentStorage;
import type * as Configuration from "@mewvis/knowledge-service/configuration";
export type CheckConfig = NoInternalFields<
  Extract<
    keyof typeof Configuration,
    "parseKnowledgeAttachmentStorageConfiguration"
  >
>;
// @ts-expect-error The package must not expose a provider-specific subpath.
import type { KnowledgeAttachmentStorage as RemovedPort } from "@mewvis/knowledge-service/attachments";
