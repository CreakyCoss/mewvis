import assert from "node:assert/strict";
import test from "node:test";
import { register } from "node:module";

// This file runs in its own test process. Fail even on an unused static import.
register(
  "data:text/javascript," +
    encodeURIComponent(`
  export async function resolve(specifier,context,next) {
    const resolved=await next(specifier,context);
    if (resolved.url==="node:sqlite" ||
        (resolved.url.includes("/providers/") && resolved.url.endsWith("/service.js")) ||
        ["/providers/builtin/sqlite/", "/providers/builtin/attachments/",
         "/embeddings.js", "/parsing/", "/ingestion/text.js", "/retrieval/", "/pdfjs-dist/"]
         .some(part=>resolved.url.includes(part))) {
      throw new Error("Loaded an unused knowledge engine: "+resolved.url);
    }
    return resolved;
  }
`),
);

test("discovery and config validation do not load provider implementations", async () => {
  const { createServiceSDK, registry } =
    await import("@mewvis/knowledge-service");
  assert.deepEqual(
    createServiceSDK()
      .listProviders()
      .map((p) => p.id),
    registry.ids,
  );
  assert.equal(
    registry.parse({ provider: "builtin", config: { directory: "./unused" } })
      .config.files,
    true,
  );
});
test("an external provider runs the public file contract with all local engines disabled", async (t) => {
  const { startTestServer, providerOptions } = await import("./server.mjs");
  const { objectStore } = await import("./direct-fixture.mjs");
  const { verifyContract } = await import("./contract.mjs");
  const store = await objectStore(t);
  const app = await startTestServer({
    ...providerOptions(store.create, [store.origin]),
    web: false,
    port: 0,
    token: "host-secret",
  });
  t.after(() => app.close());
  await verifyContract(app.server.rpcEndpoint);
});
