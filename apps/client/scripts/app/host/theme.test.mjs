import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { build } from "esbuild";

const result = await build({
  entryPoints: [new URL("../../../src/workbench/pages/applications/run/sandbox-document.ts", import.meta.url).pathname],
  bundle: true,
  write: false,
  format: "esm",
  plugins: [
    {
      name: "theme-css",
      setup(builder) {
        builder.onResolve({ filter: /tokens\.css\?raw$/ }, () => ({
          path: new URL("../../../../../packages/design-system/tokens.css", import.meta.url).pathname,
          namespace: "theme",
        }));
        builder.onLoad({ filter: /.*/, namespace: "theme" }, async ({ path }) => ({
          contents: `export default ${JSON.stringify(await readFile(path, "utf8"))}`,
        }));
      },
    },
  ],
});
const { canReadAppearance, sandboxDocument, readApplicationTheme } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);

function sandbox() {
  const styles = new Map();
  const classes = new Set();
  const events = [];
  const listeners = new Map();
  const root = {
    dataset: {},
    style: { setProperty: (key, value) => styles.set(key, value), removeProperty: (key) => styles.delete(key) },
    classList: { toggle: (key, enabled) => (enabled ? classes.add(key) : classes.delete(key)) },
  };
  const parent = { postMessage() {} };
  const window = {};
  const html = sandboxDocument({ style: "", script: "" });
  vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
    window,
    document: { documentElement: root },
    parent,
    addEventListener: (name, handler) => listeners.set(name, handler),
    dispatchEvent: (event) => events.push(event),
    CustomEvent: class {
      constructor(type, options) {
        this.type = type;
        this.detail = options.detail;
      }
    },
  });
  return {
    styles,
    classes,
    events,
    root,
    window,
    html,
    send: (message, source = parent) =>
      listeners.get("message")({ source, data: { channel: "mewvis-app-ui-v1", ...message } }),
  };
}

test("sandbox receives host tokens before ready, updates without changing mode and falls back for older hosts", () => {
  const app = sandbox();
  app.send({
    type: "host:init",
    host: { theme: "light", themeTokens: { "--primary": "#123456", "--background": "#ffffff" } },
  });
  assert.equal(app.styles.get("--primary"), "#123456");
  assert.equal(app.events.at(-1).type, "mewvis:ready");
  app.send({ type: "host:theme", theme: "light", themeTokens: { "--primary": "#654321" } });
  assert.equal(app.styles.get("--primary"), "#654321");
  assert.equal(app.styles.has("--background"), false);
  assert.equal(app.window.mewvisApplication.getHost().themeTokens["--primary"], "#654321");
  assert.equal(app.events.at(-1).detail, "light");
  app.send({ type: "host:theme", theme: "dark" });
  assert.deepEqual(
    [...app.styles],
    ["top", "right", "bottom", "left"].map((edge) => [`--mewvis-safe-area-${edge}`, "0px"]),
  );
  assert.equal(app.classes.has("dark"), true);
  assert.equal(app.root.dataset.theme, "dark");
  assert.match(app.html, /--primary:/);
  assert.match(app.html, /--error:/);
});

test("viewport applies safe areas before ready and updates without reinitializing the application", () => {
  const app = sandbox();
  const viewport = {
    fullscreen: true,
    immersive: true,
    safeArea: { top: 40, right: 88, bottom: 0, left: 80 },
  };
  app.send({ type: "host:init", host: { theme: "light", viewport } });
  assert.equal(app.styles.get("--mewvis-safe-area-top"), "40px");
  assert.equal(app.styles.get("--mewvis-safe-area-left"), "80px");
  assert.equal(app.styles.get("--mewvis-safe-area-right"), "88px");
  assert.equal(app.events.at(-1).type, "mewvis:ready");
  app.send({ type: "host:viewport", viewport: null }, {});
  assert.equal(app.window.mewvisApplication.getHost().viewport, viewport);
  assert.equal(app.styles.get("--mewvis-safe-area-top"), "40px");
  app.send({ type: "host:theme", theme: "dark", themeTokens: { "--primary": "blue" } });
  assert.equal(app.styles.get("--mewvis-safe-area-top"), "40px");
  const restored = {
    fullscreen: false,
    immersive: false,
    safeArea: { top: 0, right: 0, bottom: 0, left: 0 },
  };
  app.send({ type: "host:viewport", viewport: restored });
  assert.equal(app.window.mewvisApplication.getHost().viewport, restored);
  assert.equal(app.styles.get("--mewvis-safe-area-top"), "0px");
  assert.equal(app.events.at(-1).type, "mewvis:viewport");
  assert.equal(app.events.at(-1).detail, restored);
  assert.equal(app.events.filter((event) => event.type === "mewvis:ready").length, 1);
});

test("non-parent messages cannot replace theme; malformed tokens are ignored", () => {
  const app = sandbox();
  app.send({ type: "host:theme", theme: "dark", themeTokens: { "--primary": "red" } }, {});
  assert.equal(app.styles.size, 0);
  assert.equal(app.events.length, 0);
  app.send({
    type: "host:theme",
    theme: "light",
    themeTokens: { color: "red", "--primary": null, "--error": "", "--info": "blue" },
  });
  assert.deepEqual([...app.styles], [["--info", "blue"]]);
});

test("host exports only design-system properties and reads current values", () => {
  globalThis.document = { documentElement: { dataset: { theme: "dark" }, classList: { contains: () => false } } };
  const values = {
    "--primary": "#123456",
    "--control-height": "2.25rem",
    "--radius-control": "0.5rem",
    "--text-body-size": "0.9375rem",
    "--focus-ring-width": "2px",
    "--app-private": "private",
  };
  globalThis.getComputedStyle = () => ({ getPropertyValue: (key) => values[key] ?? "" });
  try {
    const { theme, themeTokens } = readApplicationTheme();
    assert.equal(theme, "dark");
    for (const [key, value] of Object.entries(values)) {
      if (key !== "--app-private") assert.equal(themeTokens[key], value, key);
    }
    assert.equal("--app-private" in themeTokens, false);
    values["--primary"] = "#abcdef";
    values["--control-height"] = "2.5rem";
    assert.equal(readApplicationTheme().themeTokens["--primary"], "#abcdef");
    assert.equal(readApplicationTheme().themeTokens["--control-height"], "2.5rem");
  } finally {
    delete globalThis.document;
    delete globalThis.getComputedStyle;
  }
});

test("embedded view runtime and blob frames are available only on explicit opt-in", () => {
  const ordinary = sandbox();
  assert.equal(ordinary.window.mewvisApplication.views, undefined);
  assert.match(ordinary.html, /frame-src 'none'/);
  const enabled = sandboxDocument({ script: "", style: "" }, undefined, { embeddedViews: true });
  assert.match(enabled, /frame-src blob:/);
  assert.match(enabled, /createApplicationViewHost/);
  assert.match(enabled, /connect-src 'none'/);
  assert.doesNotMatch(enabled, /allow-same-origin/);
});

test("both modes require the appearance grant and a trusted source, independent of the plugin name", () => {
  const app = { id: "@example/palette", source: "bundled", permissions: ["appearance.read"] };
  assert.ok(canReadAppearance(app));
  assert.equal(canReadAppearance({ ...app, id: "@mewvis/design-system-lab", permissions: [] }), false);
  assert.equal(canReadAppearance({ ...app, source: "installed" }), false);
  assert.equal(canReadAppearance({ ...app, source: "instance" }), false);
});

test("applied theme updates do not expose settings navigation or drafts", () => {
  const app = sandbox();
  const api = app.window.mewvisApplication;
  const applied = { version: 1, preset: "default", scheme: "system" };
  app.send({ type: "host:init", host: { theme: "light", appearance: { applied, systemMode: "light" } } });
  assert.equal("openAppearanceSettings" in api, false);
  const appearance = { applied: { ...applied, preset: "rose" }, systemMode: "dark" };
  app.send({ type: "host:theme", theme: "dark", appearance });
  assert.equal(api.getHost().appearance, appearance);
  assert.equal("preview" in api.getHost().appearance, false);
  app.send({ type: "host:theme", theme: "light" });
  assert.equal(api.getHost().appearance, undefined);
});
