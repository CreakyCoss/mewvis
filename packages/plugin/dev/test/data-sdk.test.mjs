import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { packApplication } from "../src/tooling.mjs";

test("data SDK is browser-safe and can be packaged from a application outside the monorepo", async () => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-data-sdk-"));
  try {
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({
        name: "@example/data-sdk",
        version: "1.0.0",
        type: "module",
      }),
    );
    await mkdir(join(root,"plugin"));
    await writeFile(join(root,"plugin.config.ts"),'export default {displayName:"Data",permissions:["application-data","application-workspaces"],entry:"./plugin/index.js"}');
    await writeFile(join(root,"plugin/index.js"),`
      import { createApplicationDataClient } from "@mewvis/plugin-sdk/data";
      export default {apply(){}, connect:createApplicationDataClient};
    `);
    const { outputRoot } = await packApplication({ source: root, quiet: true });
    const { default: {connect} } = await import(
      pathToFileURL(join(outputRoot, "index.js")).href
    );
    const client = connect({
      version: 1,
      request: async () => ({ ok: true, value: "persisted" }),
    });
    assert.equal(await client.storage.getItem("key"), "persisted");

    const result = await build({
      stdin: {
        contents: 'export * from "@mewvis/plugin-sdk/data";',
        resolveDir: process.cwd(),
      },
      bundle: true,
      write: false,
      platform: "browser",
      format: "esm",
      metafile: true,
    });
    assert.ok(
      result.outputFiles[0].text.includes("createApplicationDataClient"),
    );
    assert.deepEqual(
      Object.keys(result.metafile.inputs).filter(
        (path) =>
          !path.endsWith("data/index.js") &&
          path !== "<stdin>" &&
          !/\/product-config\/(?:index\.js|product\.config\.json)$/.test(path),
      ),
      [],
    );
    const manifest = JSON.parse(
      await readFile(join(outputRoot, "package.json"), "utf8"),
    );
    assert.equal(manifest.dependencies, undefined);
    assert.deepEqual(manifest.mewvis.permissions, [
      "application-data",
      "application-workspaces",
    ]);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
