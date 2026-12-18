import test from "node:test";
import { register } from "node:module";

// This file runs in its own test process. Fail even on an unused static import.
register(
  "data:text/javascript," +
    encodeURIComponent(`
  export async function resolve(specifier,context,next) {
    const resolved=await next(specifier,context);
    if (resolved.url==="node:sqlite" || [
      "/providers/builtin/", "/embeddings.js", "/parsing/", "/ingestion/text.js",
      "/retrieval/", "/builtin.js", "/pdfjs-dist/",
    ].some(part=>resolved.url.includes(part))) {
      throw new Error("Loaded built-in knowledge dependency: "+resolved.url);
    }
    return resolved;
  }
`),
);

test("an external provider runs the public file contract with all local engines disabled", async (t) => {
  const { startTestServer } = await import("./server.mjs");
  const { objectStore } = await import("./direct-fixture.mjs");
  const { verifyContract } = await import("./contract.mjs");
  const store = await objectStore(t);
  const app = await startTestServer({
    configuration: {
      provider: "custom",
      implementation: store.create(),
      transferOrigins: [store.origin],
    },
    web: false,
    port: 0,
    token: "host-secret",
  });
  t.after(() => app.close());
  await verifyContract(app.server.rpcEndpoint);
});
