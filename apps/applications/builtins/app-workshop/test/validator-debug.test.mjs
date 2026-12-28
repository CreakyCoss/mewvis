import assert from "node:assert/strict";
import { Session } from "node:inspector/promises";
import { test } from "node:test";
import { loadBuiltins } from "../scripts/builtins.mjs";

test("building the mini-app catalog keeps bundled code out of debugger script URLs", async (t) => {
  const session = new Session();
  session.connect();
  t.after(() => session.disconnect());
  await session.post("Debugger.enable");
  const inlineScripts = [];
  session.on("Debugger.scriptParsed", ({ params: { url } }) => {
    // Record lengths only so a regression cannot flood the console with source.
    if (url.startsWith("data:")) inlineScripts.push(url.length);
  });

  const catalog = await loadBuiltins();
  assert.ok(catalog.length > 0);
  assert.deepEqual(inlineScripts, []);
});
