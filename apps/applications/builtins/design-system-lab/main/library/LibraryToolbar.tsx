import { useEffect, useRef } from "react";
import { ArrowLeft, ChevronRight, LayoutGrid, List } from "lucide-react";
import { SearchInput } from "design-system/components/search-input";
import { Kbd } from "design-system/components/ui/kbd";
import { pages } from "../catalog";
import type { LabNavigation } from "../useLabNavigation";

function SearchBox({ navigation }: { navigation: LabNavigation }) {
  const { query, search, results, open } = navigation;
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const shortcut = (event: KeyboardEvent) => {
      if (
        event.key !== "/" ||
        event.defaultPrevented ||
        event.isComposing ||
        event.ctrlKey ||
        event.altKey ||
        event.metaKey
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        (event.target.isContentEditable ||
          event.target.closest("input,textarea,select,[role=dialog],[role=menu],[role=combobox]"))
      )
        return;
      if (document.querySelector('[aria-modal=true],[role="listbox"],[role="menu"]')) return;
      event.preventDefault();
      input.current?.select();
    };
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, []);

  return (
    <div className="library-search">
      <SearchInput
        ref={input}
        label="搜索组件"
        clearLabel="清空组件搜索"
        aria-keyshortcuts="/"
        value={query}
        className="border-border/60 bg-background px-9 shadow-none"
        onChange={search}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing && query.trim() && results[0]) {
            event.preventDefault();
            open(results[0]);
          }
        }}
      />
      {!query && (
        <Kbd className="absolute right-2 border bg-card pointer-coarse:hidden" aria-hidden>
          /
        </Kbd>
      )}
    </div>
  );
}

export function LibraryToolbar({ navigation }: { navigation: LabNavigation }) {
  const { page, category, currentGroup, searching, results, detail, view, setView, back } = navigation;
  if (detail) {
    return (
      <div className="library-toolbar library-path">
        <button type="button" onClick={back} className="app-control-focus app-touch-target">
          <ArrowLeft aria-hidden className="size-icon" />
          返回
        </button>
        <span className="h-4 w-px bg-border" />
        {pages[page].label}
        <ChevronRight aria-hidden className="size-icon-sm" />
        <span className="text-foreground">{currentGroup}</span>
      </div>
    );
  }

  return (
    <div className="library-toolbar">
      <div className="library-heading">
        <h1 className="text-title font-semibold">
          {searching ? (
            "搜索结果"
          ) : category === "AI Elements" ? (
            <>
              <span className="@max-[23rem]/lab:sr-only">AI Elements</span>
              <span aria-hidden className="hidden @max-[23rem]/lab:inline">
                AI 元素
              </span>
            </>
          ) : (
            category || "全部组件"
          )}
        </h1>
        <span role="status" className="text-caption tabular-nums text-muted-foreground">
          {results.length} 个组件
        </span>
      </div>
      <div className="library-tools">
        <SearchBox navigation={navigation} />
        <span className="h-4 w-px shrink-0 bg-border" />
        <div className="flex gap-0.5" role="group" aria-label="组件视图">
          <button
            type="button"
            className="app-control-focus library-action"
            title="画廊"
            aria-label="画廊"
            aria-pressed={view === "gallery"}
            onClick={() => setView("gallery")}
          >
            <LayoutGrid aria-hidden />
          </button>
          <button
            type="button"
            className="app-control-focus library-action"
            title="列表"
            aria-label="列表"
            aria-pressed={view === "list"}
            onClick={() => setView("list")}
          >
            <List aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
