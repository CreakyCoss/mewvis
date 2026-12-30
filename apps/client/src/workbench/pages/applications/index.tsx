import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Grid3X3, LoaderCircle, PanelsTopLeft, Plus, Search, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "design-system/components/ui/button";
import { TooltipProvider } from "design-system/components/ui/tooltip";
import { listApplicationTools, saveApplicationToolPolicy } from "@/api/applications/tools";
import { browsing, useApplicationCatalogStore, type Tab } from "./catalog-store";
import { applicationItem, matchesQuery, editPath, projectItem, projectKey, runPath, type CatalogItem } from "./catalog";
import { Hint } from "./components/application-card";
import { ApplicationDetails, type ToolState } from "./components/application-details";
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
    catalog,
    images,
    projects,
    isLoading,
    error,
    projectError,
    loadingProjects,
    defaultDirectory,
    views,
    pins,
    savePreferences,
    refresh,
    loadImages,
    loadProjects,
  } = useApplicationCatalogStore();
  const [tab, setTab] = useState<Tab>(browsing.tab);
  const [queries, setQueries] = useState({ ...browsing.queries });
  const [creating, setCreating] = useState(false);
  const [details, setDetails] = useState<CatalogItem | null>(null);
  const [policy, setPolicy] = useState<ToolState | null>(null);
  const policyRequest = useRef(0);
  const search = useRef<HTMLInputElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const query = queries[tab];
  const normalizedQuery = query.trim().toLowerCase();
  const view = views[tab];
  const apps = catalog.applications.map((app) => applicationItem(app, images[app.id]));
  const mine = projects.map((project) => projectItem(project, images[projectKey(project.id)]));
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
      for (const app of catalog.applications) if (visible(applicationItem(app))) loadImages(app, view === "gallery");
    }
    for (const project of projects) {
      if ((tab === "mine" || project.savedVersionId) && visible(projectItem(project)))
        loadImages(project, view === "gallery");
    }
  }, [tab, view, pins, normalizedQuery, catalog, projects, loadImages]);

  useEffect(() => {
    void refresh();
    void loadProjects();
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
  }, [refresh, loadProjects]);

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
  const loadPolicy = async () => {
    if (!details?.application) return;
    const request = ++policyRequest.current;
    setPolicy({});
    try {
      const tools = await listApplicationTools(details.id);
      if (request === policyRequest.current) setPolicy({ tools });
    } catch (error) {
      if (request === policyRequest.current) setPolicy({ error: String(error) });
    }
  };
  const savePolicy = async () => {
    if (!details?.application || !policy?.tools || policy.saving) return;
    setPolicy({ ...policy, saving: true, error: undefined });
    try {
      await saveApplicationToolPolicy(
        details.id,
        policy.tools.filter((t) => t.enabled).map((t) => t.name),
      );
      setPolicy(null);
      setDetails(null);
      toast.success("工具授权已保存");
    } catch (error) {
      setPolicy({ ...policy, saving: false, error: String(error) });
    }
  };
  const common = {
    pins: pinned,
    query: normalizedQuery,
    view,
    onOpen: (item: CatalogItem) => navigate(runPath(item.id)),
    onDetails: (item: CatalogItem) => {
      setPolicy(null);
      setDetails(item);
    },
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
        {details && (
          <ApplicationDetails
            item={{ ...details, ...images[details.id] }}
            policy={policy}
            onLoad={loadPolicy}
            onChange={(tools) => setPolicy({ tools, dirty: true })}
            onSave={savePolicy}
            onClose={() => {
              policyRequest.current++;
              setDetails(null);
              setPolicy(null);
            }}
          />
        )}
      </section>
    </TooltipProvider>
  );
};
