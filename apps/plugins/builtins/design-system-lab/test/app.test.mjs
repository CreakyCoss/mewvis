import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { validateApplication } from "@mewvis/plugin-dev/tooling";
import { PRODUCT_KEYS } from "@mewvis/product-config";
import { defaultAppearance } from "design-system/lib/appearance";
import { resolvePreview } from "../main/appearance.ts";
import { branches, colors, corners, foundations, icons, lengths, pages, shadows, typography } from "../main/catalog.ts";

test("the lab is a registered, enabled, fullscreen sandbox with read-only appearance access and no host tools", async () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  const registry = JSON.parse(await readFile(new URL("../../../registry.json", import.meta.url), "utf8"));
  assert.equal(registry.plugins.filter((name) => name === "design-system-lab").length, 1);
  const { manifest, project } = await validateApplication(root);
  assert.equal(manifest.name, "@mewvis/design-system-lab");
  const config = manifest[PRODUCT_KEYS.pluginManifest];
  assert.equal(config.displayName, "设计系统");
  assert.equal(config.defaultEnabled, true);
  assert.deepEqual(config.permissions, ["appearance.read"]);
  assert.equal(config.ui.kind, "sandbox");
  assert.equal(config.ui.layout, "fullscreen");
  assert.equal(config.ui.immersive, true);
  assert.equal(project.config.host, undefined);
  assert.equal(config.agentAccess, undefined);
  assert.deepEqual(branches, ["foundations", "components", "patterns"]);
  assert.deepEqual(Object.keys(pages), ["home", "foundations", ...foundations, "components", "patterns", "search"]);
});

test("catalog entries refer to real tokens and color roles are unique", async () => {
  const css = await readFile(new URL(import.meta.resolve("design-system/tokens.css")), "utf8");
  const tokens = new Set([...css.matchAll(/--([\w-]+)\s*:/g)].map((item) => item[1]));
  const names = Object.values(colors)
    .flat()
    .map(([key]) => key);
  assert.equal(names.length, new Set(names).size);
  const displayed = [
    ...names,
    ...typography.flatMap(([key]) => [key + "-size", key + "-leading"]),
    ...corners.map(([key]) => key),
    ...icons,
    ...lengths.filter((key) => key !== "spacing"),
    ...shadows.map(([key]) => key),
    "motion-fast",
    "motion-base",
    "ease-standard",
  ];
  for (const key of displayed) assert.ok(tokens.has(key), key);
  for (const [, key] of css.matchAll(/--([\w-]+)\s*:\s*(?:#|color-mix\()/g)) {
    assert.ok(names.includes(key), `Missing swatch for --${key}`);
  }
});

test("host mode uses the actual CSS, the opposite mode uses matching presets and dimensions", () => {
  const themeTokens = Object.freeze({
    "--primary": "#2064BE",
    "--radius": ".5rem",
    "--text-body-size": ".875rem",
    "--control-height": "2.5rem",
    "--ring": "#123456",
    "--surface": "#edeff2",
  });
  const preview = resolvePreview({ theme: "light", themeTokens }, null);
  assert.equal(preview.settings.preset, "ocean");
  assert.deepEqual(preview.settings.overrides, { bodySize: 14, density: "relaxed" });
  assert.equal(preview.light.tokens["--ring"], "#123456");
  assert.equal(preview.dark.tokens["--ring"], undefined);
  assert.equal(preview.dark.tokens["--primary"], "#85baff");
  assert.equal(preview.dark.tokens["--control-height"], "2.5rem");
  assert.equal(preview.dark.tokens["--text-body-size"], "0.875rem");
  assert.equal(preview.dark.tokens["--surface"], undefined);
  const custom = resolvePreview(
    { theme: "dark", themeTokens: { "--primary": "#a19ef1", "--radius": ".375rem" } },
    null,
  );
  assert.equal(custom.settings.overrides.radius, 6);
  assert.equal(custom.dark.tokens["--primary"], "#a19ef1");
  assert.equal(custom.light.tokens["--primary"], "#5a56d6");
});

test("editable overrides preserve a background that differs from the matched preset", () => {
  const preview = resolvePreview(
    {
      theme: "light",
      themeTokens: {
        "--primary": "#AE3869",
        "--background": "#F7F8FC",
      },
    },
    null,
  );
  assert.equal(preview.settings.preset, "rose");
  assert.deepEqual(preview.settings.overrides, { base: "cool" });
  assert.equal(preview.dark.values.base, "cool");
  const short = resolvePreview(
    { theme: "dark", themeTokens: { "--primary": "#ACE", "--background": "#171717" } },
    null,
  );
  assert.deepEqual(short.settings.overrides, { dark: "#aaccee", base: "neutral" });
  assert.equal(short.dark.tokens["--primary"], "#ACE");
  assert.equal(short.light.tokens["--background"], "#f8f8f8");
});

test("a local preview neither changes the host nor follows live host changes until restored", () => {
  const draft = Object.freeze({ ...defaultAppearance, preset: "pine" });
  const before = Object.freeze({ theme: "light", themeTokens: Object.freeze({ "--primary": "#305fa5" }) });
  const after = { theme: "light", themeTokens: { "--primary": "#355ba0" } };
  assert.equal(resolvePreview(before, null).light.tokens["--primary"], "#305fa5");
  assert.deepEqual(resolvePreview(before, draft), resolvePreview(after, draft));
  assert.equal(resolvePreview(after, null).light.tokens["--primary"], "#355ba0");
  for (const host of [null, { theme: "dark" }, { theme: "dark", themeTokens: {} }]) {
    const result = resolvePreview(host, null);
    assert.deepEqual(result.settings, defaultAppearance);
    assert.equal(result.light.tokens["--primary"], "#5a56d6");
    assert.equal(result.dark.tokens["--primary"], "#a8a4ff");
  }
});

test("the bundled host provides exact editable inputs for both modes, including corrected colors", () => {
  const applied = {
    ...defaultAppearance,
    preset: "clay",
    scheme: "dark",
    overrides: { light: "#265286", dark: "#000000" },
  };
  const host = {
    theme: "dark",
    themeTokens: { "--primary": "#afafaf", "--ring": "#afafaf" },
    applied,
    systemMode: "light",
  };
  const preview = resolvePreview(host, null);
  assert.deepEqual(preview.settings, applied);
  assert.equal(preview.dark.tokens["--primary"], "#afafaf");
  assert.equal(preview.dark.values.dark, "#000000");
  assert.equal(preview.light.tokens["--primary"], applied.overrides.light);
  assert.equal(preview.light.values.base, "warm");
  assert.equal(preview.light.tokens["--ring"], undefined);
  const trial = resolvePreview(host, defaultAppearance);
  assert.equal(trial.dark.tokens["--primary"], "#a8a4ff");
  assert.deepEqual(host.applied, applied);
});
