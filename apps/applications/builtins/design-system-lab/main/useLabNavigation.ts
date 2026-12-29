import { useLayoutEffect, useRef, useState } from "react";
import { collections, foundations, pages, type Collection, type Page } from "./catalog";
import { studyGroups, type Study } from "./compositions/catalog";
import { filterSamples, groups, type GalleryGroup, type GalleryItem } from "./library/catalog";

const catalogs: Record<Collection, GalleryGroup[]> = {
  components: groups,
  compositions: studyGroups,
};
const allGroups = [...groups, ...studyGroups];
const allItems = allGroups.flatMap<GalleryItem>((group) => group.items);
const relatedStudies: Record<Study["id"], GalleryItem["id"][]> = {
  "search-input": ["input-group", "filter-bar"],
  "segmented-control": ["toggle-group", "filter-bar"],
  "filter-bar": ["search-input", "segmented-control", "popover"],
  "empty-state": ["empty", "button"],
  "loading-button": ["button", "spinner"],
  "form-dialog": ["dialog", "field", "loading-button"],
  "settings-row": ["label", "switch"],
};
type Tab = "preview" | "scene" | "code";
type Detail = { item: GalleryItem; tab: Tab } | "scene";

function initialPage(): Page {
  const initial = new URLSearchParams(window.location.search).get("page");
  return initial && Object.hasOwn(pages, initial) ? (initial as Page) : "home";
}

export function useLabNavigation() {
  const [origin, setOrigin] = useState(initialPage);
  const [expanded, setExpanded] = useState(() => !collections.some((key) => key === origin));
  const [categories, setCategories] = useState({
    components: "通用",
    compositions: "",
  });
  const [view, setView] = useState<"gallery" | "list">("gallery");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<Detail | null>(null);
  const main = useRef<HTMLElement>(null);
  const previous = useRef<{ top: number; trigger: string } | null>(null);

  // A search can open an item from the other collection. Keep its originating
  // page, category and query intact until an explicit navigation.
  const item = detail && detail !== "scene" ? detail.item : null;
  const scene = detail === "scene";
  const page: Page = scene ? "compositions" : item ? ("path" in item ? "components" : "compositions") : origin;
  const collection = collections.find((key) => key === page);
  const catalog = collection ? catalogs[collection] : [];
  const category = collection ? categories[collection] : "";
  const group = item && catalog.find((group) => group.items.includes(item));
  const currentGroup = group?.title ?? category;
  const related =
    item && "hint" in item
      ? relatedStudies[item.id]
          .map((id) => allItems.find((candidate) => candidate.id === id))
          .filter((entry) => entry !== undefined)
      : (group?.items.filter((entry) => entry !== item).slice(0, 5) ?? []);
  const searching = Boolean(query.trim());
  const results =
    detail || !collection
      ? []
      : filterSamples(searching ? "" : category, query, searching ? allGroups : catalog).flatMap(
          (group) => group.items,
        );

  useLayoutEffect(() => {
    const panel = main.current;
    if (!panel) return;
    const restore = scene || item ? null : previous.current;
    panel.scrollTo(0, restore?.top ?? 0);
    const target = restore && panel.querySelector<HTMLElement>(`[data-open="${restore.trigger}"]`);
    (target || panel).focus({ preventScroll: true });
    if (restore) previous.current = null;
  }, [page, item, scene]);

  function navigate(next: Page, group?: string) {
    previous.current = null;
    setOrigin(next);
    setDetail(null);
    setQuery("");
    if (next === "components" || next === "compositions") {
      if (group !== undefined) setCategories((value) => ({ ...value, [next]: group }));
      setExpanded(false);
    } else if (foundations.some((key) => key === next) || next === "home") {
      setExpanded(true);
    }
    main.current?.scrollTo(0, 0);
  }

  function search(value: string) {
    setQuery(value);
    main.current?.scrollTo(0, 0);
  }

  function open(next: GalleryItem | "scene", tab?: Tab) {
    if (!detail)
      previous.current = {
        top: main.current?.scrollTop ?? 0,
        trigger: next === "scene" ? "" : next.id,
      };
    setDetail(
      next === "scene"
        ? next
        : {
            item: next,
            tab: tab ?? ("scene" in next && next.scene ? "scene" : "preview"),
          },
    );
    setExpanded(false);
  }

  return {
    main,
    page,
    navigate,
    expanded,
    setExpanded,
    collection,
    catalog,
    category,
    currentGroup,
    view,
    setView,
    query,
    search,
    searching,
    results,
    detail,
    item,
    related,
    open,
    back: () => setDetail(null),
  };
}

export type LabNavigation = ReturnType<typeof useLabNavigation>;
