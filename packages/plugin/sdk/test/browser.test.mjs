import test from "node:test";
import assert from "node:assert/strict";
import { appearance, writeClipboardText } from "../browser/index.js";
import { PRODUCT_KEYS, productId } from "@mewvis/product-config";

test("appearance follows readiness and updates, exposing only the granted fields", (t) => {
  const events = new EventTarget();
  let info = null;
  for (const [key, value] of [
    ["window", events],
    [PRODUCT_KEYS.applicationGlobal, { version: 1, getHost: () => info }],
  ]) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
    Object.defineProperty(globalThis, key, { configurable: true, value });
  }
  assert.equal(appearance.get(), null);
  const snapshots = [];
  const stop = appearance.subscribe((value) => snapshots.push(value));
  info = { theme: "dark", themeTokens: { "--primary": "#abc" }, tools: [] };
  events.dispatchEvent(new Event(productId(":ready")));
  assert.deepEqual(snapshots, [{ theme: "dark", themeTokens: info.themeTokens }]);
  info.appearance = { applied: { preset: "rose" }, systemMode: "light", draft: {} };
  events.dispatchEvent(new Event(productId(":theme")));
  assert.deepEqual(snapshots[1], {
    ...snapshots[0], applied: info.appearance.applied, systemMode: "light",
  });
  assert.deepEqual(appearance.get(), snapshots[1]);
  stop();
  events.dispatchEvent(new Event(productId(":theme")));
  assert.equal(snapshots.length, 2);
  appearance.subscribe((value) => snapshots.push(value))();
  assert.equal(snapshots.length, 3);
});
test("clipboard copies through the sandbox capability without reading native clipboard state", async () => {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, "mewvisApplication");
  const copied = [];
  Object.defineProperty(globalThis, "mewvisApplication", { configurable: true, value: { version: 1, writeClipboardText: async text => { copied.push(text); } } });
  try {
    await writeClipboardText("原酒馆消息");
    assert.deepEqual(copied, ["原酒馆消息"]);
    await assert.rejects(writeClipboardText({ text: "bad" }), /必须是文本/);
  } finally {
    if (descriptor) Object.defineProperty(globalThis, "mewvisApplication", descriptor);
    else delete globalThis.mewvisApplication;
  }
});
