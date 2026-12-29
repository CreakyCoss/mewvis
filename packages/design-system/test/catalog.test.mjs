import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { samples } from "../catalog/index.ts";
import { exampleSources } from "../catalog/generated.ts";

test("catalog and preview registry are in sync with source modules", () => {
  execFileSync(process.execPath, [fileURLToPath(new URL("../scripts/sync-catalog.mjs", import.meta.url)), "--check"]);
  const sources = samples.flatMap(({ examples }) => examples.map(({ source }) => source).filter(Boolean));
  assert.deepEqual(sources.sort(), Object.keys(exampleSources).sort());
  for (const item of samples.filter(({ example }) => example.source)) {
    assert.ok(item.responsibilities?.component.trim(), item.id);
    assert.ok(item.responsibilities?.caller.trim(), item.id);
  }
});
