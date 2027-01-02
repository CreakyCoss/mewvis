import type { ApplicationHostInfo } from "@mewvis/plugin-sdk/browser";
import {
  appearanceDensities,
  appearancePresets,
  defaultAppearance,
  matchAppearanceBase,
  normalizeAppearance,
  resolveAppearance,
  type AppearanceMode,
  type AppearanceSettings,
} from "design-system/lib/appearance";

type Host = Pick<ApplicationHostInfo, "theme" | "themeTokens" | "appearance"> | null;
export type Preset = AppearanceSettings["preset"];
export const presets = Object.keys(appearancePresets) as Preset[];

function pixels(raw?: string) {
  if (!raw || !/^(?:\d+|\d*\.\d+)(px|rem)$/.test(raw)) return undefined;
  return parseFloat(raw) * (raw.endsWith("rem") ? 16 : 1);
}

// Older hosts only send resolved tokens for the current mode. Recover the
// editable inputs we recognize when the applied settings are unavailable.
function editableHost(host: Host): AppearanceSettings {
  if (host?.appearance) return normalizeAppearance(host.appearance.applied);
  if (!host?.themeTokens) return defaultAppearance;
  const tokens = host.themeTokens;
  const primary = tokens["--primary"]
    ?.trim()
    .toLowerCase()
    .replace(/^#([\da-f])([\da-f])([\da-f])$/, "#$1$1$2$2$3$3");
  const preset = presets.find((key) => appearancePresets[key][host.theme] === primary) ?? "default";
  const density = Object.entries(appearanceDensities).find(
    ([, spec]) => spec.height === pixels(tokens["--control-height"]),
  )?.[0];
  return normalizeAppearance({
    ...defaultAppearance,
    preset,
    overrides: {
      [host.theme]: primary,
      bodySize: pixels(tokens["--text-body-size"]),
      radius: pixels(tokens["--radius"]),
      density,
      base: matchAppearanceBase(tokens["--background"], host.theme),
    },
  });
}

export function resolvePreview(host: Host, draft: AppearanceSettings | null) {
  const settings = draft ?? editableHost(host);
  function resolve(mode: AppearanceMode) {
    const appearance = resolveAppearance({ ...settings, scheme: mode });
    // When following the host, show exactly what it sent, including any
    // computed aliases. Never carry them into another mode or a local preset.
    if (!draft && host?.theme === mode && host.themeTokens) {
      for (const [key, value] of Object.entries(host.themeTokens)) {
        if (/^--[\w-]+$/.test(key) && typeof value === "string" && value.trim()) {
          appearance.tokens[key as `--${string}`] = value;
        }
      }
    }
    return appearance;
  }
  return { settings, light: resolve("light"), dark: resolve("dark") };
}
