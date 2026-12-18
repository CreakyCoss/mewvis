import { registry } from "@mewvis/knowledge-service";
import { fileURLToPath } from "node:url";
import { startKnowledgeServer } from "@mewvis/knowledge-service/server";
export { loadKnowledgeConfiguration } from "@mewvis/knowledge-service/server";
export function startTestServer({ web = true, ...options }) {
  return startKnowledgeServer({
    ...options,
    ...(web
      ? {
          staticDirectory: fileURLToPath(
            new URL("../dist/client/", import.meta.url),
          ),
        }
      : {}),
  });
}

export function providerOptions(create, transferOrigins = []) {
  return {
    configuration: { provider: "test.provider", config: { transferOrigins } },
    serviceOptions: {
      registry: registry.with({
        id: "test.provider",
        name: "Test provider",
        configSchema: {
          type: "object",
          additionalProperties: false,
          properties: {},
        },
        allowTransferOrigins: true,
        create,
      }),
    },
  };
}
