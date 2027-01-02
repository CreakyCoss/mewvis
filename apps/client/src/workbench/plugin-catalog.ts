import type { ExtensionUICatalogSource } from "@mewvis/plugin-host/ui/react";
import { listExtensionUIContributions } from "@/api/extensions";
import { useEffect } from "react";
import { create } from "zustand";
import {
  listPlugins,
  installPlugin,
  configurePlugin,
  removePlugin,
  subscribePluginChanges,
  type Plugin,
  type PluginPatch,
} from "@/api/plugins";

interface Catalog {
  items: Plugin[];
  loaded: boolean;
  isLoading: boolean;
  error: string;
  invalidate(): Promise<void>;
  refresh(): Promise<void>;
  install(sourcePath: string, review: string): Promise<void>;
  configure(id: string, patch: PluginPatch): Promise<void>;
  remove(id: string): Promise<void>;
}

export const applicationPlugins = (items: Plugin[]) =>
  items.filter((item) => item.enabled && item.hasPage && !item.workspaceId && !item.error);

export const usePluginCatalogStore = create<Catalog>((set) => {
  let pending: Promise<void> | undefined;
  let dirty = false;
  // Invalidate in-flight reads on writes or events. Only the latest snapshot may be published.
  const refresh = (): Promise<void> => {
    if (pending) return pending;
    set({ isLoading: true, error: "" });
    pending = (async () => {
      do {
        dirty = false;
        try {
          const items = await listPlugins();
          if (!dirty) set({ items, loaded: true, error: "" });
        } catch (error) {
          if (!dirty) set({ error: error instanceof Error ? error.message : String(error) });
        }
      } while (dirty);
    })().finally(() => {
      pending = undefined;
      set({ isLoading: false });
    });
    return pending;
  };
  const invalidate = () => {
    dirty = true;
    return refresh();
  };
  return {
    items: [],
    loaded: false,
    isLoading: false,
    error: "",
    refresh,
    invalidate,
    async install(path, review) {
      await installPlugin(path, review);
      await invalidate();
    },
    async configure(id, patch) {
      await configurePlugin(id, patch);
      await invalidate();
    },
    async remove(id) {
      await removePlugin(id);
      await invalidate();
    },
  };
});

// The workbench keeps one subscription for slots and management, even while switching pages.
export const extensionUICatalog: ExtensionUICatalogSource = {
  list: listExtensionUIContributions,
  subscribe: async (changed) => {
    // A local management write can finish before WebKit delivers its event stream.
    // Use the same committed snapshots for the management page and the mounted slots.
    const stop = await subscribePluginChanges(() => {
      const catalog = usePluginCatalogStore.getState();
      if (catalog.loaded || catalog.isLoading || catalog.error) void catalog.invalidate();
      else changed();
    });
    const unsubscribe = usePluginCatalogStore.subscribe((next, previous) => {
      if (next.items !== previous.items || (next.error && !previous.error)) changed();
    });
    return () => {
      unsubscribe();
      stop();
    };
  },
};

export function usePluginCatalog() {
  const catalog = usePluginCatalogStore();
  const { loaded, refresh } = catalog;
  useEffect(() => {
    if (!loaded) void refresh();
  }, [loaded, refresh]);
  return catalog;
}
