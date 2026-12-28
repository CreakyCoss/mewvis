import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import * as contract from "design-system/contracts/appearance";
import {
  appearancePresets,
  contrastRatio,
  defaultAppearance,
  isAppearanceSettings,
  sameAppearance,
  normalizeAppearance,
  primaryScale,
  resolveAppearance,
} from "design-system/lib/appearance";
import { cn } from "../lib/utils.ts";

const css = await readFile(new URL("../tokens.css", import.meta.url), "utf8");
const [light, dark] = css.split(".dark,");
const declarations = (rule) =>
  Object.fromEntries([...rule.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v]));

test("the UI and server entry points share appearance presets and validation", () => {
  assert.equal(appearancePresets, contract.appearancePresets);
  assert.equal(defaultAppearance, contract.defaultAppearance);
  assert.equal(isAppearanceSettings, contract.isAppearanceSettings);
  assert.equal(normalizeAppearance, contract.normalizeAppearance);
});

test("standalone defaults match both CSS modes, including the two contrast reference surfaces", () => {
  assert.doesNotMatch(css, /@import/);
  const rules = { light: declarations(light), dark: { ...declarations(light), ...declarations(dark) } };
  for (const mode of ["light", "dark"]) {
    const { tokens, values } = resolveAppearance(defaultAppearance, mode);
    for (const [key, value] of Object.entries(tokens)) assert.equal(rules[mode][key], value, key);
    assert.equal(tokens["--primary"], values[mode]);
    assert.equal(rules[mode]["--page-header-title-size"], "1.125rem");
    assert.equal(rules[mode]["--page-header-title-leading"], "1.5rem");
    assert.equal(rules[mode]["--background"], mode === "light" ? "#f7f8fc" : "#171720");
    assert.equal(rules[mode]["--muted"], mode === "light" ? "#eef0f5" : "#2a2a35");
  }
});

test("the sampling scale uses actual resolved primaries at 600 and 300", () => {
  for (const preset of Object.keys(appearancePresets)) {
    const settings = { ...defaultAppearance, preset };
    const light = resolveAppearance(settings, "light").tokens["--primary"];
    const dark = resolveAppearance(settings, "dark").tokens["--primary"];
    const scale = primaryScale(light, dark);
    assert.deepEqual(
      scale.map(([stop]) => stop),
      [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950],
    );
    assert.equal(new Map(scale).get(300), dark);
    assert.equal(new Map(scale).get(600), light);
    for (const [, hex] of scale) assert.match(hex, /^#[0-9a-f]{6}$/);
  }
});

test("invalid settings fall back, unknown fields and redundant overrides are discarded", () => {
  for (const input of [null, 7, [], {}, { version: 2, preset: "ocean" }, { version: 1, preset: "__proto__" }]) {
    assert.deepEqual(normalizeAppearance(input), defaultAppearance);
  }
  const input = {
    version: 1,
    preset: "ocean",
    scheme: "sepia",
    other: true,
    overrides: {
      light: "#2064BE",
      dark: "var(--foreground)",
      base: "sun",
      radius: -1,
      bodySize: 15.5,
      density: "constructor",
      "--primary": "red",
    },
  };
  assert.deepEqual(normalizeAppearance(input), { ...defaultAppearance, preset: "ocean" });
  const overrides = { radius: 0, bodySize: 18, light: "#AABBCC", density: "relaxed", base: "warm" };
  const normalized = normalizeAppearance({ ...input, overrides });
  assert.deepEqual(normalized.overrides, { ...overrides, light: "#aabbcc" });
  assert.deepEqual(normalizeAppearance(normalized), normalized);
  assert.equal(resolveAppearance(normalized).name, "自定义");
  assert.deepEqual(
    normalizeAppearance({ ...defaultAppearance, overrides: { radius: 17, bodySize: 13 } }),
    defaultAppearance,
  );
});

test("six presets keep the chosen mode, original primaries and readable button labels", () => {
  assert.equal(Object.keys(appearancePresets).length, 6);
  for (const [preset, values] of Object.entries(appearancePresets)) {
    for (const mode of ["light", "dark"]) {
      const system = resolveAppearance({ ...defaultAppearance, preset }, mode);
      const locked = resolveAppearance(
        { ...defaultAppearance, preset, scheme: mode },
        mode === "dark" ? "light" : "dark",
      );
      assert.deepEqual(system, locked);
      assert.equal(system.mode, mode);
      assert.equal(system.tokens["--primary"], values[mode]);
      assert.ok(contrastRatio(system.tokens["--primary"], system.tokens["--primary-foreground"]) >= 4.5);
    }
  }
});

test("density is independent of typography and preset selection", () => {
  for (const [density, height, gap, inset] of [
    ["compact", 32, 12, 16],
    ["standard", 36, 16, 20],
    ["relaxed", 40, 20, 24],
  ]) {
    const { tokens } = resolveAppearance({ ...defaultAppearance, preset: "ocean", overrides: { density } });
    assert.deepEqual(
      ["--control-height", "--space-group", "--space-inset"].map((key) => parseFloat(tokens[key]) * 16),
      [height, gap, inset],
    );
    assert.equal(tokens["--radius"], "0.5rem");
    assert.equal(tokens["--text-body-size"], "0.9375rem");
  }
});

test("unreadable accents are corrected without overwriting the requested color or status colors", () => {
  assert.equal(contrastRatio("#ffffff", "#000000"), 21);
  assert.equal(contrastRatio("#888888", "#888888"), 1);
  for (const base of ["cool", "neutral", "warm"]) {
    for (const mode of ["light", "dark"]) {
      for (const color of ["#ffffff", "#000000", "#ff00ff", "#777777", "#00ff00", "#0000ff", "#ffff00"]) {
        const { values, tokens } = resolveAppearance(
          { ...defaultAppearance, overrides: { base, [mode]: color } },
          mode,
        );
        const primary = tokens["--primary"];
        const muted = tokens["--muted"] ?? (mode === "dark" ? "#2a2a35" : "#eef0f5");
        assert.equal(values[mode], color);
        assert.ok(contrastRatio(primary, muted) >= 4.5);
        assert.ok(contrastRatio(primary, tokens["--primary-foreground"]) >= 4.5);
        assert.equal("--error" in tokens, false);
        if (contrastRatio(color, muted) < 4.5) assert.notEqual(color, primary);
      }
    }
  }
});

test("semantic utilities merge with explicit sizes and never replace text colors", () => {
  assert.equal(cn("text-label text-foreground"), "text-label text-foreground");
  assert.equal(cn("text-primary text-caption", "text-body"), "text-primary text-body");
  assert.equal(cn("h-control rounded-control text-label", "h-8 rounded-none text-lg"), "h-8 rounded-none text-lg");
  assert.equal(cn("gap-group rounded-panel p-inset", "gap-0 p-0"), "rounded-panel gap-0 p-0");
});

test("strict settings reject out-of-range fields, CSS and unsupported payloads before normalization", () => {
  const overrides = { light: "#ABCDEF", dark: "#f3c872", radius: 0, bodySize: 18, density: "compact", base: "warm" };
  const input = { ...defaultAppearance, overrides };
  assert.ok(isAppearanceSettings(input));
  assert.ok(isAppearanceSettings(defaultAppearance));
  for (const bad of [
    null,
    [],
    {},
    { ...input, style: {} },
    { ...input, version: 2 },
    { ...input, scheme: "auto" },
    { ...input, preset: "__proto__" },
    { ...input, preset: "constructor" },
  ])
    assert.equal(isAppearanceSettings(bad), false);
  for (const bad of [
    null,
    [],
    new Map(),
    new Date(),
    { "--primary": "#55c" },
    { light: "#abc" },
    { dark: "var(--accent)" },
    { dark: "#00000000" },
    { radius: 0.5 },
    { radius: 17 },
    { bodySize: 13 },
    { bodySize: "18" },
    { base: "constructor" },
    { density: "large" },
    { density: "toString" },
  ])
    assert.equal(isAppearanceSettings({ ...input, overrides: bad }), false);

  assert.ok(sameAppearance(input, normalizeAppearance(input)));
  assert.ok(sameAppearance(defaultAppearance, { ...defaultAppearance, overrides: { radius: 10, light: "#5A56D6" } }));
  assert.ok(!sameAppearance(defaultAppearance, { ...defaultAppearance, scheme: "light" }));
  assert.ok(!sameAppearance(defaultAppearance, { ...defaultAppearance, overrides: { dark: "#ebfafe" } }));
});
