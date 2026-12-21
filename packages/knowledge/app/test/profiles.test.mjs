import assert from "node:assert/strict";
import test from "node:test";
import { openProfile } from "../dist/hooks/use-provider-connections.js";
import { Knowledge } from "@mewvis/knowledge-sdk";
import { startKnowledgeServer } from "@mewvis/knowledge-service/server";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";

test("the page owns individual clients, the caller owns the workspace", async (t) => {
  const configDirectory = await mkdtemp(join(tmpdir(), "app-workspace-"));
  const app = await startKnowledgeServer({
    configDirectory: join(configDirectory, "settings"),
    port: 0,
  });
  t.after(async () => {
    await app.close();
    await rm(configDirectory, { recursive: true, force: true });
  });
  const knowledge = await Knowledge.connect({ endpoint: app.server.url });
  const profile = await knowledge.connections.create({
    provider: "builtin",
    name: "Local",
    config: { directory: configDirectory },
  });
  const tab = await openProfile(knowledge, profile);
  await tab.release();
  await assert.rejects(tab.client.service.describe());
  const next = await openProfile(knowledge, profile);
  await next.client.service.describe();
  await knowledge.close();
  await assert.rejects(next.client.service.describe());
});
