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
