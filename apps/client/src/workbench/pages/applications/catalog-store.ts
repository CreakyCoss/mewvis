import { create } from "zustand";
import { appStorageKey } from "@mewvis/product-config";
import {
  getApplicationCover,
  getApplicationIcon,
  listApplicationUi,
  type ApplicationUiApplication,
  type ApplicationUiCatalog,
} from "@/api/applications";
import {
  api,
  APPLICATION_ID,
  type ProjectSummary,
  type ProjectImages,
  type ProjectDetail,
} from "@/api/applications/projects";
import { projectKey } from "./catalog";

export type Tab = "home" | "library" | "mine";
export type View = "grid" | "gallery";
type Preferences = { pins: string[] | null; views: Record<Tab, View> };

const preferenceKey = appStorageKey("applications:launcher:v1");
const defaults: Preferences = { pins: null, views: { home: "grid", library: "gallery", mine: "gallery" } };

const preferences = (): Preferences => {
  try {
    const value = JSON.parse(localStorage.getItem(preferenceKey) || "null");
    const views = { ...defaults.views };
    for (const tab of Object.keys(views) as Tab[]) {
      const view = value?.views?.[tab];
      if (view === "grid" || view === "gallery") views[tab] = view;
    }
    const pins =
      Array.isArray(value?.pins) && value.pins.every((id: unknown) => typeof id === "string")
        ? Array.from(new Set<string>(value.pins))
        : null;
    return { views, pins };
  } catch {
    return defaults;
  }
};

type CatalogState = Preferences & {
  catalog: ApplicationUiCatalog;
  isLoading: boolean;
  error: string;
  refresh(): Promise<void>;
  loadImages(item: ApplicationUiApplication | ProjectSummary | ProjectDetail, withCover?: boolean): void;
  images: Record<string, ProjectImages>;
  updateImages(id: string, refs: ProjectImages): void;
  projects: ProjectSummary[];
  defaultDirectory: string;
  projectError: string;
  loadingProjects: boolean;
  loadProjects(): Promise<void>;
  savePreferences(patch: Partial<Preferences>): void;
};

// Only the launcher reads this transient state. Returning from a running app must not require
// changes to the existing fullscreen back link or extra navigation history entries.
export const browsing = {
  tab: "home" as Tab,
  queries: { home: "", library: "", mine: "" },
  offsets: { home: 0, library: 0, mine: 0 },
};

const imageKeys = new Map<string, string>();

export const useApplicationCatalogStore = create<CatalogState>((set, get) => ({
  ...preferences(),
  catalog: { applications: [] },
  isLoading: false,
  error: "",
  images: {},
  projects: [],
  loadingProjects: false,
  projectError: "",
  defaultDirectory: "",
  savePreferences: (patch) => {
    const { pins, views } = { pins: get().pins, views: get().views, ...patch };
    set({ pins, views });
    try {
      localStorage.setItem(preferenceKey, JSON.stringify({ pins, views }));
    } catch {
      /* Private window: retain preferences in memory. */
    }
  },
  updateImages: (id, refs) => {
    set((state) => ({
      projects: state.projects.map((project) => (project.id === id ? { ...project, ...refs } : project)),
    }));
  },
  loadImages: (item, withCover = false) => {
    const local = "savedVersionId" in item;
    const id = local ? projectKey(item.id) : item.id;
    if (local && item.error) return;
    for (const kind of ["icon", "cover"] as const) {
      if (!item[kind] || (kind === "cover" && !withCover)) continue;
      const slot = kind + ":" + id;
      const key = JSON.stringify([local ? null : item.version, item[kind]]);
      if (imageKeys.get(slot) === key) continue;
      imageKeys.set(slot, key);
      const request = local
        ? api.image(item.id, kind)
        : kind === "icon"
          ? getApplicationIcon(id)
          : getApplicationCover(id);
      void request
        .catch(() => null)
        .then((src) => {
          if (imageKeys.get(slot) !== key) return;
          if (!src) imageKeys.delete(slot);
          set((state) => ({ images: { ...state.images, [id]: { ...state.images[id], [kind]: src || undefined } } }));
        });
    }
  },
  refresh: async () => {
    if (get().isLoading) return;
    set({ isLoading: true, error: "" });
    try {
      const catalog = await listApplicationUi();
      const applications = catalog.applications.filter((a) => a.id !== APPLICATION_ID && a.source !== "project");
      set({ catalog: { applications } });
      if (get().pins === null && applications.length) {
        get().savePreferences({ pins: applications.filter((a) => !a.error).map((a) => a.id) });
      }
    } catch (error) {
      set({ error: String(error) });
    } finally {
      set({ isLoading: false });
    }
  },
  loadProjects: async () => {
    if (get().loadingProjects) return;
    set({ loadingProjects: true, projectError: "" });
    try {
      const result = await api.list();
      set({ projects: result.projects, defaultDirectory: result.defaultDirectory });
    } catch (error) {
      set({ projectError: String(error) });
    } finally {
      set({ loadingProjects: false });
    }
  },
}));
