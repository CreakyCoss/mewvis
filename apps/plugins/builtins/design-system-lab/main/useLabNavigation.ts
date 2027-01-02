import { useLayoutEffect, useRef, useState } from "react";
import { findSample, groups, matchingExample, type Sample } from "design-system/catalog";
import { branches, foundations, pages, type Page } from "./catalog";
import { patterns, type Pattern } from "./patterns/catalog";
import { useMedia } from "./ui";

type Location = {
  page: Page;
  category?: string;
  item?: Sample;
  scene?: string;
  pattern?: Pattern;
  query?: string;
};
type Entry = Location & { top?: number; trigger?: string };
type History = { entries: Entry[]; index: number };

const branchFor = (page: Page) =>
  foundations.some((key) => key === page) ? "foundations" : branches.find((key) => key === page);

const forComponent = (item: Sample, query = ""): Location => ({
  page: "components",
  item,
  scene: matchingExample(item, query).id,
  category: groups.find((group) => group.items.includes(item))!.title,
});

function initialHistory(): History {
  const params = new URLSearchParams(window.location.search);
  const key = params.get("page");
  const page =
    key === "compositions" ? "patterns" : key && key !== "search" && Object.hasOwn(pages, key) ? (key as Page) : "home";
  const entries: Entry[] = [{ page }];
  if (page === "components") {
    const item = findSample(params.get("component"));
    const group = groups.find((entry) => (item ? entry.items.includes(item) : entry.id === params.get("category")));
    if (group) entries[0] = { page, category: group.title, trigger: item?.id ?? "" };
    if (item) entries.push(forComponent(item, params.get("scene") ?? ""));
  } else if (page === "patterns") {
    const pattern = patterns.find((entry) => entry.id === params.get("example"));
    if (pattern) {
      entries[0] = { page, trigger: pattern.id };
      entries.push({ page, pattern });
    }
  }
  return { entries, index: entries.length - 1 };
}

export function useLabNavigation() {
  const [{ entries, index }, setHistory] = useState(initialHistory);
  const current = entries[index]!;
  // Switching examples stays in the current entry and keeps focus on the scene control.
  const [scene, setScene] = useState(current.scene);
  const { page, category = "", item, pattern, query = "" } = current;
  const branch = branchFor(page);
  const [expanded, setExpanded] = useState(() => ({
    foundations: branch === "foundations",
    components: !branch || branch === "components",
    patterns: branch === "patterns",
  }));
  // Move the shared search ref between the header and rail in a single render.
  const desktop = useMedia("(min-width: 860px)");
  const main = useRef<HTMLElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const guard = useRef<((action: () => void) => void) | null>(null);
  const keepSearchFocus = useRef(false);

  useLayoutEffect(() => {
    const panel = main.current;
    if (!panel) return;
    const trigger = current.trigger && panel.querySelector<HTMLElement>('[data-open="' + current.trigger + '"]');
    panel.scrollTo(0, current.top ?? 0);
    if (trigger && current.top === undefined) trigger.scrollIntoView({ block: "nearest" });
    if (keepSearchFocus.current) {
      searchField.current?.focus({ preventScroll: true });
      keepSearchFocus.current = false;
    } else {
      (trigger || panel).focus({ preventScroll: true });
    }
  }, [current]);

  function requestChange(action: () => void) {
    if (guard.current) guard.current(action);
    else action();
  }

  function transition(next: History, focusSearch = false) {
    requestChange(() => {
      const target = next.entries[next.index]!;
      const nextBranch = branchFor(target.page);
      if (nextBranch) setExpanded((open) => ({ ...open, [nextBranch]: true }));
      keepSearchFocus.current = focusSearch;
      setScene(target.scene);
      setHistory(next);
    });
  }

  function snapshot(target?: Location) {
    const from = document.activeElement?.closest<HTMLElement>("[data-open]");
    // Safari does not focus a button clicked with the mouse. Remember the card
    // explicitly when opening a detail from the gallery or with Enter.
    const trigger =
      target?.item?.id ?? target?.pattern?.id ?? (from && main.current?.contains(from) && from.dataset.open);
    const saved = entries.slice();
    saved[index] = { ...current, ...(scene && { scene }), top: main.current?.scrollTop ?? 0, trigger: trigger || "" };
    return saved;
  }

  function visit(target: Location) {
    if (
      page === target.page &&
      category === (target.category ?? "") &&
      item === target.item &&
      pattern === target.pattern
    ) {
      main.current?.scrollTo(0, 0);
      return;
    }
    const next = [...snapshot(target).slice(0, index + 1), target].slice(-36);
    transition({ entries: next, index: next.length - 1 }, target.page === "search");
  }

  function navigate(next: Page, key?: string) {
    if (next === "components" && key) return visit({ page: next, category: key });
    const example = next === "patterns" && patterns.find((entry) => entry.id === key);
    visit(example ? { page: next, pattern: example } : { page: next });
  }

  function travel(delta: number) {
    if (entries[index + delta]) transition({ entries: snapshot(), index: index + delta });
  }

  function search(value: string) {
    if (page !== "search") {
      if (value.trim()) visit({ page: "search", query: value });
    } else if (!value.trim()) {
      transition(
        index ? { entries: entries.slice(0, index), index: index - 1 } : { entries: [{ page: "home" }], index: 0 },
        true,
      );
    } else {
      // Keep a whole search, including edits during IME composition, in one history entry.
      transition({ entries: [...entries.slice(0, index), { page: "search", query: value }], index }, true);
    }
  }

  return {
    desktop,
    main,
    page,
    branch,
    navigate,
    expanded,
    setExpanded,
    pattern,
    guard,
    category,
    query,
    search,
    searchField,
    item,
    scene,
    setScene,
    open: (sample: Sample) => visit(forComponent(sample, query)),
    back: () => travel(-1),
    forward: () => travel(1),
    canGoBack: index > 0,
    canGoForward: index + 1 < entries.length,
  };
}

export type LabNavigation = ReturnType<typeof useLabNavigation>;
