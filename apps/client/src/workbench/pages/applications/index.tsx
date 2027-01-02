import { applicationPlugins, usePluginCatalog } from "@/workbench/plugin-catalog";
import { useEffect, useMemo, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Grid3X3, LoaderCircle, PanelsTopLeft, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "design-system/components/ui/button";
import { TooltipProvider } from "design-system/components/ui/tooltip";
import { browsing, useApplicationCatalogStore, type Tab } from "./catalog-store";
import { applicationItem, matchesQuery, editPath, projectItem, projectKey, runPath, type CatalogItem } from "./catalog";
import { Hint } from "./components/application-card";
import { ApplicationDetails } from "./components/application-details";
import { HomeTab } from "./tabs/home";
import { LibraryTab } from "./tabs/library";
import { MineTab } from "./tabs/mine";
import { CreateApplicationDialog } from "./create";
import "./launcher.css";

const tabs = [
  ["home", "首页"],
  ["library", "应用库"],
  ["mine", "我的应用"],
] as const;
const modes = [
  ["grid", "网格视图", Grid3X3],
  ["gallery", "画廊视图", PanelsTopLeft],
] as const;

export const ApplicationUiPage = () => {
  const navigate = useNavigate();
  const {
    images,
    projects,
    projectError,
    loadingProjects,
    defaultDirectory,
    views,
    pins,
    savePreferences,
    loadImages,
    loadProjects,
  } = useApplicationCatalogStore();
  const { items, isLoading, error, refresh } = usePluginCatalog();
  const applications = useMemo(() => applicationPlugins(items), [items]);
  useEffect(() => {
    if (pins === null && applications.length)
      savePreferences({ pins: applications.filter((app) => !app.error).map((app) => app.id) });
  }, [pins, applications, savePreferences]);
  const [tab, setTab] = useState<Tab>(browsing.tab);
  const [queries, setQueries] = useState({ ...browsing.queries });
  const [creating, setCreating] = useState(false);
  const [detailsId, setDetailsId] = useState<string | null>(null);
  const search = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const query = queries[tab];
  const normalizedQuery = query.trim().toLowerCase();
  const view = views[tab];
  const apps = applications.map((app) => applicationItem(app, images[app.id]));
  const published = new Map(items.filter((item) => item.workspaceId).map((item) => [item.workspaceId, item]));
  const mine = projects.map((project) =>
    projectItem(project, images[projectKey(project.id)], published.get(project.id)),
  );
  const details = apps.find((item) => item.id === detailsId) ?? mine.find((item) => item.id === detailsId);
  const library = [...apps, ...mine.filter((item) => !!item.version && !item.error)];
  const pinned = pins ?? apps.map((item) => item.id);
  const busy = tab === "mine" ? loadingProjects : isLoading;
  const failure =
    tab === "mine"
      ? projectError
      : error || (tab === "library" || pinned.some((id) => id.startsWith("project:")) ? projectError : "");
  useEffect(() => {
    const wanted = tab === "home" && pins ? new Set(pins) : null;
    const visible = (item: CatalogItem) => (!wanted || wanted.has(item.id)) && matchesQuery(item, normalizedQuery);
    if (tab !== "mine") {
      for (const app of applications) if (visible(applicationItem(app))) loadImages(app, view === "gallery");
    }
    for (const project of projects) {
      if ((tab === "mine" || project.savedVersionId) && visible(projectItem(project)))
        loadImages(project, view === "gallery");
    }
  }, [tab, view, pins, normalizedQuery, applications, projects, loadImages]);

  const needProjects = tab !== "home" || pinned.some((id) => id.startsWith("project:"));
  useEffect(() => {
    if (needProjects) void loadProjects();
  }, [needProjects, loadProjects]);

  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (event.target as HTMLElement)?.closest("input,textarea,[contenteditable=true],[role=dialog],[role=menu]")
      )
        return;
      event.preventDefault();
      search.current?.focus();
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  useLayoutEffect(() => {
    if (viewport.current) viewport.current.scrollTop = browsing.offsets[tab];
  }, [tab, view, query, apps.length, mine.length]);

  const switchTab = (next: Tab) => {
    browsing.tab = next;
    setTab(next);
  };
  const changeQuery = (text: string) => {
    browsing.queries[tab] = text;
    browsing.offsets[tab] = 0;
    setQueries({ ...browsing.queries });
  };
  const togglePin = (item: CatalogItem) => {
    const index = pinned.indexOf(item.id);
    if (index < 0) {
      savePreferences({ pins: [...pinned, item.id] });
      toast.success(`已添加到首页 · ${item.name}`);
      return;
    }
    savePreferences({ pins: pinned.filter((id) => id !== item.id) });
    toast(`已从首页移除 · ${item.name}`, {
      action: {
        label: "撤销",
        onClick: () => {
          const next = [...(useApplicationCatalogStore.getState().pins ?? [])];
          if (!next.includes(item.id)) {
            next.splice(index, 0, item.id);
            savePreferences({ pins: next });
          }
        },
      },
    });
  };
  const common = {
    pins: pinned,
    query: normalizedQuery,
    view,
    onOpen: (item: CatalogItem) => navigate(runPath(item.id)),
    onDetails: (item: CatalogItem) => setDetailsId(item.id),
    onPin: togglePin,
    onClear: () => changeQuery(""),
  };
  return (
    <TooltipProvider delayDuration={350}>
      <section className="app-launcher" aria-label="应用">
        <header className="launcher-header">
          <h1>应用</h1>
          <div className="launcher-search">
            <Search size={15} aria-hidden />
            <input
              type="text"
              ref={search}
              aria-label="搜索应用"
              value={query}
              autoComplete="off"
              onChange={(e) => changeQuery(e.target.value)}
              placeholder={tab === "mine" ? "搜索我的应用" : tab === "library" ? "搜索应用库" : "搜索应用"}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  changeQuery("");
                  search.current?.blur();
                }
              }}
            />
            {query ? (
              <button
                aria-label="清空搜索"
                onClick={() => {
                  changeQuery("");
                  search.current?.focus();
                }}
              >
                <X size={14} />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
          <button type="button" className="launcher-create" onClick={() => setCreating(true)}>
            <Plus size={15} />
            创建应用
          </button>
        </header>
        <nav className="launcher-nav" aria-label="浏览应用">
          {tabs.map(([key, name]) => (
            <button
              key={key}
              type="button"
              className="launcher-tab"
              aria-pressed={key === tab}
              onClick={() => switchTab(key)}
            >
              {name}
            </button>
          ))}
          <div role="group" aria-label="显示方式">
            {modes.map(([value, label, Icon]) => (
              <Hint key={value} text={label}>
                <button
                  type="button"
                  aria-label={label}
                  aria-pressed={value === view}
                  onClick={() => {
                    if (view !== value) {
                      browsing.offsets[tab] = 0;
                      savePreferences({ views: { ...views, [tab]: value } });
                    }
                  }}
                >
                  <Icon size={16} />
                </button>
              </Hint>
            ))}
          </div>
        </nav>
        <div
          className="launcher-results"
          id="application-main"
          ref={viewport}
          data-tab={tab}
          role="region"
          aria-label={tabs.find(([key]) => key === tab)?.[1]}
          aria-busy={busy}
          onScroll={(e) => {
            browsing.offsets[tab] = e.currentTarget.scrollTop;
          }}
        >
          {failure && (
            <div
              role="alert"
              className="mt-4 flex items-center justify-between gap-2 text-sm break-words text-destructive"
            >
              {failure}
              <Button
                size="sm"
                variant="outline"
                onClick={() => void (failure === projectError ? loadProjects() : refresh())}
              >
                重新加载
              </Button>
            </div>
          )}
          {busy && !(tab === "mine" ? mine.length : library.length) ? (
            <div className="launcher-empty">
              <LoaderCircle className="animate-spin" />
              正在读取应用
            </div>
          ) : tab === "home" ? (
            <HomeTab
              {...common}
              items={library}
              onLibrary={() => switchTab("library")}
              onOrder={(pins) => savePreferences({ pins })}
            />
          ) : tab === "library" ? (
            <LibraryTab {...common} items={library} />
          ) : (
            <MineTab {...common} items={mine} onEdit={(item) => navigate(editPath(item.project!.id))} />
          )}
        </div>
        {creating && (
          <CreateApplicationDialog
            defaultDirectory={defaultDirectory}
            onClose={() => setCreating(false)}
            onCreated={(project) => {
              setCreating(false);
              void loadProjects();
              browsing.queries.mine = "";
              browsing.offsets.mine = 0;
              switchTab("mine");
              navigate(editPath(project.id));
            }}
          />
        )}
        {details && <ApplicationDetails item={details} onClose={() => setDetailsId(null)} />}
      </section>
    </TooltipProvider>
  );
};
