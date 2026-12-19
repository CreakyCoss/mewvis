import { Knowledge } from "@mewvis/knowledge-sdk";
import { startKnowledgeServer } from "@mewvis/knowledge-service/server";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

export async function setup(t, options = {}) {
  const root = await mkdtemp(join(tmpdir(), "knowledge-workspace-"));
  const configDirectory = join(root, "config");
  const servers = [];
  t.after(async () => {
    for (const s of servers) await s.close();
    await rm(root, { recursive: true, force: true });
  });
  async function start() {
    const server = await startKnowledgeServer({
      configDirectory,
      port: 0,
      ...options,
    });
    servers.push(server);
    const endpoint = server.server.url;
    const knowledge = await Knowledge.connect({
      endpoint,
      token: options.token,
    });
    t.after(() => knowledge.close());
    return {
      knowledge,
      endpoint,
      close: async () => {
        await knowledge.close();
        await server.close();
      },
    };
  }
  return { root, configDirectory, start, ...(await start()) };
}
