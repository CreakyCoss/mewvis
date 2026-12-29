import { useLayoutEffect, useRef, useState } from "react";
import { collections, foundations, pages, type Page } from "./catalog";
import { filterSamples, findSample, groups, samples, type Sample } from "./library/catalog";
import { patterns, type Pattern } from "./patterns/catalog";

const relatedIds: Partial<Record<Sample["id"], Sample["id"][]>> = {
  "search-input": ["input-group", "collection-toolbar"],
  "segmented-control": ["toggle-group", "collection-toolbar"],
  "collection-toolbar": ["search-input", "segmented-control", "data-table", "selection-list"],
  empty: ["button", "alert", "skeleton"],
  button: ["button-group", "spinner", "toggle"],
  spinner: ["button", "progress", "skeleton"],
  "form-dialog": ["dialog", "form", "field", "button", "confirm-dialog"],
  "confirm-dialog": ["alert-dialog", "form-dialog"],
  "settings-row": ["label", "switch", "section", "settings-section"],
  table: ["data-table", "selection-list"],
  "data-table": ["table", "selection-list", "collection-toolbar", "checkbox"],
  "selection-list": ["item", "data-table", "checkbox"],
  "page-layout": ["page-header", "toolbar", "section", "status-bar", "split-view"],
  "status-bar": ["toolbar", "collection-toolbar", "form"],
  "page-header": ["page-layout", "collection-toolbar", "settings-section", "toolbar"],
  toolbar: ["action-menu", "button-group", "collection-toolbar", "status-bar"],
  "action-menu": ["toolbar", "dropdown-menu", "context-menu", "confirm-dialog"],
  container: ["stack", "grid", "page-layout"],
  grid: ["stack", "container", "section"],
  stack: ["flex", "grid", "container", "toolbar"],
  flex: ["stack", "grid", "toolbar"],
  "settings-section": ["settings-row", "section", "page-layout", "separator"],
  section: ["page-layout", "settings-section", "settings-row", "form"],
  form: ["field", "form-dialog", "settings-section", "status-bar"],
  "inline-edit": ["input", "form", "form-dialog"],
  "number-input": ["input", "slider", "field"],
  "multi-select": ["combobox", "select", "tree-select"],
  "date-picker": ["calendar", "time-picker", "popover"],
  "time-picker": ["date-picker", "select", "input"],
  calendar: ["date-picker", "time-picker"],
  descriptions: ["section", "page-layout", "card"],
  tree: ["tree-select", "collapsible", "virtual-list"],
  "tree-select": ["tree", "select", "multi-select"],
  "virtual-list": ["selection-list", "scroll-area", "data-table"],
  "file-upload": ["file-preview", "form-dialog", "progress"],
  "file-preview": ["file-upload", "dialog", "descriptions"],
  "loading-overlay": ["spinner", "skeleton", "error-boundary"],
  "error-boundary": ["empty", "alert", "loading-overlay"],
  "split-view": ["page-layout", "resizable", "section", "form"],
  pane: ["stack", "container", "resizable", "scroll-area", "page-layout"],
  resizable: ["pane", "flex", "split-view"],
  chat: ["message", "prompt-input", "message-scroller", "suggestion", "model-selector"],
  message: ["chat", "markdown", "inline-citation", "sources", "message-scroller"],
  "model-selector": ["prompt-input", "chat", "dropdown-menu", "select"],
  "prompt-input": ["model-selector", "chat", "attachment", "input-group", "suggestion"],
  "message-scroller": ["message", "chat", "terminal", "scroll-area"],
  context: ["prompt-input", "chat", "popover", "progress"],
  suggestion: ["prompt-input", "chat", "questionnaire"],
  attachment: ["file-preview", "file-upload", "prompt-input"],
  questionnaire: ["confirmation", "radio-group", "chat"],
  trace: ["reasoning", "tool", "chain-of-thought", "subagent"],
  reasoning: ["trace", "tool", "chain-of-thought"],
  "chain-of-thought": ["trace", "reasoning", "tool", "plan"],
  tool: ["trace", "confirmation", "code-block", "terminal"],
  confirmation: ["tool", "checkpoint", "confirm-dialog"],
  checkpoint: ["confirmation", "chat", "file-tree"],
  task: ["plan", "queue", "subagent"],
  plan: ["task", "queue", "trace"],
  queue: ["task", "plan", "subagent"],
  subagent: ["task", "trace", "plan", "chain-of-thought"],
  sources: ["inline-citation", "message", "collapsible"],
  "inline-citation": ["sources", "message", "popover"],
  "file-tree": ["tree", "code-block", "stack-trace"],
  "stack-trace": ["test-results", "file-tree", "terminal"],
  "test-results": ["stack-trace", "terminal", "trace"],
  terminal: ["code-block", "test-results", "message-scroller"],
  "code-block": ["terminal", "markdown", "tool"],
};

type Tab = "preview" | "code";
type Detail = { item: Sample; tab: Tab };

function initialLocation() {
  const params = new URLSearchParams(window.location.search);
  const key = params.get("page");
  const page: Page = key === "compositions" ? "patterns" : key && Object.hasOwn(pages, key) ? (key as Page) : "home";
  const pattern = patterns.find((entry) => entry.id === params.get("example")) ?? patterns[0];
  const item = page === "components" ? findSample(params.get("component")) : undefined;
  const section = page === "components" ? params.get("category") : null;
  const category = groups.find((group) => (item ? group.items.includes(item) : group.id === section))?.title ?? "通用";
  return { page, pattern, item, category };
}

export function useLabNavigation() {
  const [initial] = useState(initialLocation);
  const [page, setPage] = useState(initial.page);
  const [pattern, setPattern] = useState<Pattern>(initial.pattern);
  const [expanded, setExpanded] = useState(() => !collections.some((key) => key === initial.page));
  const [category, setCategory] = useState(initial.category);
  const [view, setView] = useState<"gallery" | "list">("gallery");
  const [query, setQuery] = useState("");
  const [detail, setDetail] = useState<Detail | null>(initial.item ? { item: initial.item, tab: "preview" } : null);
  const main = useRef<HTMLElement>(null);
  const previous = useRef<{ top: number; trigger: string } | null>(null);
  const guard = useRef<((action: () => void) => void) | null>(null);
  const item = detail?.item;
  const collection = collections.find((key) => key === page);
  const group = item && groups.find((group) => group.items.includes(item));
  const currentGroup = group?.title ?? category;
  const related =
    (item &&
      relatedIds[item.id]
        ?.map((id) => samples.find((candidate) => candidate.id === id))
        .filter((entry) => entry !== undefined)) ??
    group?.items.filter((entry) => entry !== item).slice(0, 5) ??
    [];
  const searching = Boolean(query.trim());
  const results =
    detail || page !== "components"
      ? []
      : filterSamples(searching ? "" : category, query).flatMap<Sample>((group) => group.items);

  useLayoutEffect(() => {
    const panel = main.current;
    if (!panel) return;
    const restore = item ? null : previous.current;
    panel.scrollTo(0, restore?.top ?? 0);
    const target = restore && panel.querySelector<HTMLElement>('[data-open="' + restore.trigger + '"]');
    (target || panel).focus({ preventScroll: true });
    if (restore) previous.current = null;
  }, [page, item, pattern]);

  function requestChange(action: () => void) {
    if (guard.current) guard.current(action);
    else action();
  }

  function navigate(next: Page, group?: string) {
    if (page === "patterns" && next === page && (!group || group === pattern.id)) return;
    requestChange(() => {
      previous.current = null;
      setPage(next);
      setDetail(null);
      setQuery("");
      if (next === "components" || next === "patterns") {
        if (next === "components" && group !== undefined) setCategory(group);
        if (next === "patterns" && group) setPattern(patterns.find((entry) => entry.id === group) ?? patterns[0]);
        setExpanded(false);
      } else if (foundations.some((key) => key === next) || next === "home") {
        setExpanded(true);
      }
      main.current?.scrollTo(0, 0);
    });
  }

  function search(value: string) {
    setQuery(value);
    main.current?.scrollTo(0, 0);
  }

  function open(next: Sample, tab: Tab = "preview") {
    if (!detail) previous.current = { top: main.current?.scrollTop ?? 0, trigger: next.id };
    setDetail({ item: next, tab });
    setExpanded(false);
  }

  return {
    main,
    page,
    navigate,
    expanded,
    setExpanded,
    collection,
    pattern,
    guard,
    requestChange,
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
