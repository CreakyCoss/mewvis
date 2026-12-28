import { appStorageKey } from "@mewvis/product-config";
import {
  defaultAppearance,
  isAppearanceSettings,
  normalizeAppearance,
  type AppearanceSettings,
  type AppearanceSnapshot,
} from "design-system/lib/appearance";

export const appearanceStorageKey = appStorageKey("appearance:v1");
const legacyThemeKey = "theme";
export const darkMediaQuery = "(prefers-color-scheme: dark)";

export const startupColors = [
  ["bg", "--background"],
  ["ink", "--foreground"],
  ["muted", "--muted-foreground"],
  ["teal", "--primary"],
] as const;

type StartupPreference = { settings: AppearanceSettings; legacy: boolean };

// A database snapshot is only for first paint. Never seed another data
// directory with its cached settings, even if that directory is empty.
export function readStartupPreference(): StartupPreference | null {
  try {
    const stored = window.localStorage.getItem(appearanceStorageKey);
    if (stored !== null) {
      const value = JSON.parse(stored);
      if (value && typeof value === "object" && "settings" in value) {
        return { settings: normalizeAppearance(value.settings), legacy: false };
      }
      return { settings: normalizeAppearance(value), legacy: isAppearanceSettings(value) };
    }
  } catch {
    // A damaged entry can still fall back to the earlier light / dark choice.
  }
  try {
    const theme = window.localStorage.getItem(legacyThemeKey);
    if (theme === "light" || theme === "dark")
      return { settings: { ...defaultAppearance, scheme: theme }, legacy: true };
  } catch {
    // Storage can be unavailable even when matchMedia works.
  }
  return null;
}

export function readAppearance(): AppearanceSettings {
  return readStartupPreference()?.settings ?? defaultAppearance;
}

export function cacheAppearance(snapshot: AppearanceSnapshot): boolean {
  try {
    const serialized = JSON.stringify(snapshot);
    // The committing window receives both the command response and the host event.
    if (window.localStorage.getItem(appearanceStorageKey) !== serialized) {
      window.localStorage.setItem(appearanceStorageKey, serialized);
    }
    return true;
  } catch {
    // The configuration database has already committed the user's preference.
    return false;
  }
}
