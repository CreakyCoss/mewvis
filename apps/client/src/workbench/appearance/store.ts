import { create } from "zustand";
import {
  defaultAppearance,
  isAppearanceSettings,
  normalizeAppearance,
  resolveAppearance,
  sameAppearance,
  type AppearanceMode,
  type AppearanceSettings,
  type AppearanceSnapshot,
} from "design-system/lib/appearance";
import { getAppearanceSettings, saveAppearanceSettings } from "@/api/appearance";
import { getConnectionState, listenNode, observeConnection } from "@/transport/events";
import { cacheAppearance, darkMediaQuery, readAppearance, readStartupPreference } from "./preferences";

interface AppearanceState {
  applied: AppearanceSettings;
  systemMode: AppearanceMode;
}

export const useAppearanceStore = create<AppearanceState & { syncFailed: boolean }>(() => ({
  syncFailed: false,
  applied: defaultAppearance,
  systemMode: "light",
}));

export function currentMode({ applied, systemMode }: AppearanceState): AppearanceMode {
  return applied.scheme === "system" ? systemMode : applied.scheme;
}

const overrides = new Set<string>();

function paint({ applied, systemMode }: AppearanceState) {
  const root = document.documentElement;
  const { mode, tokens } = resolveAppearance(applied, systemMode);
  const defaults = resolveAppearance(defaultAppearance, mode).tokens;
  root.classList.toggle("dark", mode === "dark");
  root.dataset.theme = mode;
  // Leave the stylesheet in charge of default values and aliases. Only clean
  // up properties this controller previously wrote, never the whole style.
  const previous = new Set(overrides);
  overrides.clear();
  for (const [name, value] of Object.entries(tokens)) {
    if (value === defaults[name as keyof typeof defaults]) continue;
    previous.delete(name);
    root.style.setProperty(name, value);
    overrides.add(name);
  }
  for (const name of previous) root.style.removeProperty(name);
}

function update(next: AppearanceState, initial = false) {
  const current = useAppearanceStore.getState();
  const changed = !sameAppearance(current.applied, next.applied);
  if (!initial && !changed && current.systemMode === next.systemMode) return;
  if (initial || changed || currentMode(current) !== currentMode(next)) paint(next);
  useAppearanceStore.setState(changed ? next : { systemMode: next.systemMode });
}

// Only database responses and authenticated host events advance this clock.
// A stale startup cache must never outrank the actual database.
let appliedAt = -1;

function applySnapshot(snapshot: AppearanceSnapshot, readStartedAt?: number): boolean {
  const { settings, updatedAt } = snapshot;
  if (!isAppearanceSettings(settings) || !Number.isSafeInteger(updatedAt) || updatedAt < 0)
    throw new Error("外观配置无效");
  // A fresh read can reflect a different data directory after a server restart.
  // Ignore older events and responses when a newer change arrived in flight.
  if (updatedAt < appliedAt && readStartedAt !== appliedAt) return true;
  appliedAt = updatedAt;
  const { systemMode, syncFailed } = useAppearanceStore.getState();
  update({ applied: settings, systemMode });
  if (syncFailed) useAppearanceStore.setState({ syncFailed: false });
  return cacheAppearance(snapshot);
}

export async function refreshAppearance() {
  const before = appliedAt;
  try {
    const snapshot = await getAppearanceSettings();
    if (snapshot) {
      applySnapshot(snapshot, before);
      return;
    }
    if (before !== appliedAt) return;

    // Only an initial read of an empty database may import an old client preference.
    const startup = before < 0 ? readStartupPreference() : null;
    if (startup?.legacy) {
      applySnapshot(await saveAppearanceSettings(startup.settings, true));
      return;
    }
    appliedAt = 0;
    const { systemMode, syncFailed } = useAppearanceStore.getState();
    update({ applied: defaultAppearance, systemMode });
    if (syncFailed) useAppearanceStore.setState({ syncFailed: false });
    if (startup || before > 0) cacheAppearance({ settings: defaultAppearance, updatedAt: 0 });
  } catch {
    if (before === appliedAt) useAppearanceStore.setState({ syncFailed: true });
  }
}

export async function saveAppearance(settings: AppearanceSettings) {
  if (!isAppearanceSettings(settings)) throw new Error("外观参数无效");
  const saved = await saveAppearanceSettings(normalizeAppearance(settings));
  return applySnapshot(saved);
}

export function installAppearance() {
  const media = window.matchMedia(darkMediaQuery);
  const systemMode = (): AppearanceMode => (media.matches ? "dark" : "light");
  const syncSystem = () => update({ applied: useAppearanceStore.getState().applied, systemMode: systemMode() });
  update({ applied: readAppearance(), systemMode: systemMode() }, true);
  media.addEventListener("change", syncSystem);

  // The event stream also covers windows that cannot access localStorage.
  let subscription: Promise<(() => void) | undefined> | undefined;
  const subscribe = () => {
    subscription ??= listenNode<AppearanceSnapshot>("appearance_settings_changed", ({ payload }) => {
      applySnapshot(payload);
    }).catch(() => {
      // listenNode removes the handler if the initial connection fails.
      subscription = undefined;
      return undefined;
    });
  };
  subscribe();
  const disconnect = observeConnection(() => {
    const state = getConnectionState();
    if (state !== "connected" && state !== "reload-required") return;
    subscribe();
    if (appliedAt >= 0 || useAppearanceStore.getState().syncFailed) void refreshAppearance();
  });
  return () => {
    media.removeEventListener("change", syncSystem);
    disconnect();
    void subscription?.then((stop) => stop?.());
    for (const name of overrides) document.documentElement.style.removeProperty(name);
    overrides.clear();
  };
}
