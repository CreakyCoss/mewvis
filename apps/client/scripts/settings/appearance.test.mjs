import assert from "node:assert/strict";
import { test } from "node:test";
import { defaultAppearance } from "design-system/lib/appearance";
import {
  appearanceStorageKey,
  cacheAppearance,
  readAppearance,
  readStartupPreference,
} from "../../src/workbench/appearance/preferences.ts";

test("startup and live reads share defaults and safely recover older themes without writing", (t) => {
  const storage = new Map();
  globalThis.window = { localStorage: { getItem: (key) => storage.get(key) ?? null } };
  t.after(() => {
    delete globalThis.window;
  });
  assert.deepEqual(readAppearance(), defaultAppearance);
  storage.set("theme", "dark");
  const legacy = { ...defaultAppearance, scheme: "dark" };
  assert.deepEqual(readAppearance(), legacy);
  assert.deepEqual(readStartupPreference(), { settings: legacy, legacy: true });
  storage.set(appearanceStorageKey, "{broken");
  assert.deepEqual(readAppearance(), legacy);
  storage.set(appearanceStorageKey, JSON.stringify({ ...defaultAppearance, version: 7 }));
  assert.deepEqual(readAppearance(), defaultAppearance);
  storage.set(
    appearanceStorageKey,
    JSON.stringify({ ...defaultAppearance, preset: "rose", overrides: { dark: "blue", radius: 3 } }),
  );
  assert.deepEqual(readAppearance(), { ...defaultAppearance, preset: "rose", overrides: { radius: 3 } });
  assert.equal(readStartupPreference().legacy, false);
  Object.defineProperty(window, "localStorage", {
    get() {
      throw new Error("blocked");
    },
  });
  assert.deepEqual(readAppearance(), defaultAppearance);
  assert.equal(readStartupPreference(), null);
  assert.equal(cacheAppearance({ settings: defaultAppearance, updatedAt: 1 }), false);
});

test("only legacy settings are importable, cached snapshots are for startup even with a newer timestamp", (t) => {
  const settings = { ...defaultAppearance, preset: "rose" };
  const snapshot = { settings, updatedAt: Number.MAX_SAFE_INTEGER };
  const storage = new Map([
    [appearanceStorageKey, JSON.stringify(settings)],
    ["theme", "dark"],
  ]);
  let writes = 0;
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem(key, value) {
        writes++;
        storage.set(key, value);
      },
    },
  };
  t.after(() => {
    delete globalThis.window;
  });
  assert.deepEqual(readStartupPreference(), { settings, legacy: true });
  assert.ok(cacheAppearance(snapshot));
  assert.deepEqual(JSON.parse(storage.get(appearanceStorageKey)), snapshot);
  assert.deepEqual(readStartupPreference(), { settings, legacy: false });
  assert.deepEqual(readAppearance(), settings);
  assert.ok(cacheAppearance(snapshot));
  assert.equal(writes, 1);
});
