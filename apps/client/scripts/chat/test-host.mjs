import { productId } from "@mewvis/product-config";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { build } from "esbuild";
import { resolve } from "node:path";
import Ajv from "ajv";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const bundled = await build({
  entryPoints: ["scripts/chat/host.test.ts"],
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  write: false,
  plugins: [
    {
      name: "fixture-api",
      setup(build) {
        build.onResolve(
          {
            filter:
              /^@\/(transport|knowledge\/retrieval|workbench\/shell\/chat-service|api\/(agents|skills|chat|conversation-ledger)|agent-client\/runtime)$/,
          },
          () => ({
            path: resolve("scripts/chat/fixtures/api.ts"),
          }),
        );
      },
    },
  ],
});
const output = mkdtempSync(join(tmpdir(), productId("-chat-tests-")));
try {
  const file = join(output, "test.mjs");
  writeFileSync(file, bundled.outputFiles[0].text);
  const result = spawnSync(process.execPath, ["--test", file], { stdio: "inherit" });
  if (result.status !== 0) process.exitCode = result.status ?? 1;
} finally {
  rmSync(output, { recursive: true, force: true });
}
// Agent accepts declarations from the host; module paths and local execution switches are rejected.
const ajv = new Ajv({ strict: true, strictTypes: false, allowUnionTypes: true });
const dir = "../agent-runtime/protocol/v1/schema";
const model = JSON.parse(readFileSync(`${dir}/model.schema.json`, "utf8"));
const request = JSON.parse(readFileSync(`${dir}/request.schema.json`, "utf8"));
ajv.addSchema(model);
ajv.addSchema(JSON.parse(readFileSync(`${dir}/permissions.schema.json`, "utf8")));
ajv.addSchema(JSON.parse(readFileSync(`${dir}/access.schema.json`, "utf8")));
ajv.addSchema(request);
const validate = ajv.compile({ $ref: `${request.$id}#/definitions/AgentRuntimeApplication` });
assert.equal(
  validate({
    id: "fixture",
    tools: [{ name: "echo", description: "echo", parameters: { type: "object" } }],
    skills: [],
  }),
  true,
);
assert.equal(validate({ kind: "unknown", id: "fixture", entry: "", packageRoot: "/fixture" }), false);
console.log("Host application declarations schema passed.");
