import { type PointerEvent, useRef, useState } from "react";
import { ChevronLeft, Search, X } from "lucide-react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuSubContent,
} from "design-system/components/ui/dropdown-menu";
import type { useChatControls } from "../../provider";

type Controls = ReturnType<typeof useChatControls>;
type Library = NonNullable<Controls["resources"]["knowledgeCollections"]>[number];

// DropdownMenuCheckboxItem renders its indicator before the label.
const checkbox = [
  "cursor-pointer focus:text-foreground",
  "*:first:right-auto *:first:left-2.5 *:first:size-4 *:first:rounded-[4px] *:first:border *:first:border-muted-foreground/45",
  "not-aria-[checked=false]:*:first:border-primary not-aria-[checked=false]:*:first:bg-primary",
  "[&_svg]:size-3! [&_svg]:stroke-primary-foreground [&_svg]:stroke-[3.2]",
  "aria-[checked=mixed]:[&_svg]:hidden aria-[checked=mixed]:[&>span>span]:h-0.5 aria-[checked=mixed]:[&>span>span]:w-[9px] aria-[checked=mixed]:[&>span>span]:bg-primary-foreground",
].join(" ");

function ProviderType({ providerId, providerName }: Library) {
  const type = providerName || providerId;
  if (!type) return null;
  const colors =
    providerId === "builtin"
      ? "bg-primary/9 text-primary!"
      : providerId === "http-search"
        ? "bg-teal-500/10 text-teal-800! dark:text-teal-300!"
        : providerId === "weknora"
          ? "bg-amber-500/10 text-amber-800! dark:text-amber-300!"
          : "bg-sky-500/10 text-sky-800! dark:text-sky-300!";
  return (
    <span className={"max-w-[32%] shrink-0 truncate rounded-[5px] px-1.5 py-0.5 text-xs/4 font-medium " + colors}>
      {type}
    </span>
  );
}

export function ChatKnowledgeMenu({ controls, onBack }: { controls: Controls; onBack?: () => void }) {
  const { resources, options } = controls;
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const Content = onBack ? DropdownMenuContent : DropdownMenuSubContent;
  const libraries = resources.knowledgeCollections ?? [];
  const notice = resources.knowledgeNotice;
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? libraries.filter(({ label, connectionName, providerName, providerId }) =>
        [label, connectionName, providerName || providerId].some((text) => text?.toLowerCase().includes(needle)),
      )
    : libraries;

  const available = new Set(libraries.map(({ value }) => value));
  const selected = new Set(options.selectedKnowledgeCollectionIds.filter((id) => available.has(id)));
  const documents = options.knowledgeDocumentIds ?? {};
  const full = ({ value }: Library) => selected.has(value) && !documents[value];
  const all = visible.every(full);
  const outside = needle ? selected.size - visible.filter(({ value }) => selected.has(value)).length : 0;

  function toggle(items: Library[]) {
    const remove = items.every(full);
    const next = new Set(selected);
    const knowledgeDocumentIds = { ...documents };
    for (const { value } of items) {
      if (remove) next.delete(value);
      else next.add(value);
      // Only an explicit change to this library can replace a document selection.
      delete knowledgeDocumentIds[value];
    }
    controls.updateOptions({ selectedKnowledgeCollectionIds: [...next], knowledgeDocumentIds });
  }

  function filter(value: string) {
    setQuery(value);
    list.current?.scrollTo(0, 0);
  }

  function clear() {
    filter("");
    search.current?.focus();
  }

  // Radix normally moves focus between menu items as the pointer travels.
  function keepSearchFocus(event: PointerEvent) {
    if (document.activeElement === search.current) event.preventDefault();
  }

  return (
    <Content
      collisionPadding={onBack ? 10 : { top: 10, bottom: 64, left: 10, right: 10 }}
      sideOffset={onBack ? 5 : 13}
      className="flex max-h-[min(448px,var(--radix-dropdown-menu-content-available-height))] w-[min(404px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl p-0"
      onEscapeKeyDown={(event) => {
        if (event.isComposing) event.preventDefault();
        else if (query || onBack) {
          event.preventDefault();
          if (query) clear();
          else onBack?.();
        }
      }}
    >
      <section aria-label="会话知识库" className="flex min-h-0 flex-col">
        <div className="flex h-12 shrink-0 items-center gap-2.5 px-4 whitespace-nowrap max-[360px]:gap-1.5 max-[360px]:pr-3">
          {onBack && (
            <button
              type="button"
              aria-label="返回对话设置"
              onClick={onBack}
              className="-mr-2 -ml-4 grid size-11 shrink-0 place-items-center text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="size-4" />
            </button>
          )}
          <h2 className="text-[15px] font-semibold">知识库</h2>
          <span role="status" className="mr-auto truncate text-[12.5px] text-muted-foreground tabular-nums">
            已选 {selected.size} 个
          </span>
          <button
            type="button"
            className="h-11 shrink-0 cursor-pointer text-[13px] text-muted-foreground hover:text-foreground disabled:cursor-wait"
            aria-label="刷新知识库"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await controls.refreshResources();
              } finally {
                setRefreshing(false);
              }
            }}
          >
            {refreshing ? "刷新中…" : "刷新"}
          </button>
          {visible.length > 0 && (
            <button
              type="button"
              className="h-11 shrink-0 cursor-pointer text-[13px] font-medium text-primary hover:underline"
              onClick={() => toggle(visible)}
            >
              {all ? (needle ? "取消全选结果" : "取消全选") : "全选 " + visible.length + (needle ? " 个结果" : " 个库")}
            </button>
          )}
        </div>
        <div className="mx-3 mb-1 flex h-9 shrink-0 items-center gap-2 rounded-[9px] border border-border/70 bg-muted/50 pl-2.5 text-muted-foreground focus-within:border-primary/60 focus-within:bg-popover focus-within:ring-2 focus-within:ring-primary/10 max-md:h-11">
          <Search className="size-4 shrink-0" aria-hidden="true" />
          <input
            ref={search}
            aria-label="搜索知识库"
            placeholder="搜索知识库名称、供应商或类型"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => filter(event.target.value)}
            onKeyDown={(event) => {
              // Keep Radix typeahead and submenu navigation out of text editing.
              event.stopPropagation();
              if (event.nativeEvent.isComposing) return;
              if (event.key === "ArrowDown") {
                event.preventDefault();
                list.current?.querySelector<HTMLElement>('[role="menuitemcheckbox"]')?.focus();
              }
              if (event.key === "Enter") event.preventDefault();
            }}
            className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground max-md:text-base"
          />
          {query && (
            <button
              type="button"
              aria-label="清空搜索"
              onClick={clear}
              className="grid h-full w-9 cursor-pointer place-items-center hover:text-foreground max-md:w-11"
            >
              <X className="size-4" />
            </button>
          )}
        </div>
        {notice && (
          <p role="status" className="shrink-0 px-4 py-2 text-xs text-muted-foreground">
            {notice}
          </p>
        )}
        <div
          ref={list}
          className="min-h-0 overflow-y-auto overscroll-contain p-1.5"
          // Keep the search field stationary when the menu opens above the composer.
          style={{ height: libraries.length ? `calc(${libraries.length} * 2.75rem + 0.75rem)` : undefined }}
        >
          {visible.map((item, index) => (
            <DropdownMenuCheckboxItem
              key={item.value}
              textValue={item.label}
              title={[
                item.label,
                item.connectionName,
                item.providerName || item.providerId,
                item.description,
                item.documentCount != null && item.documentCount + " 篇",
              ]
                .filter(Boolean)
                .join(" · ")}
              className={checkbox + " min-h-11 gap-2 py-2 pr-2.5 pl-9 hover:bg-muted focus:bg-muted"}
              checked={selected.has(item.value) && !full(item) ? "indeterminate" : full(item)}
              onSelect={(event) => event.preventDefault()}
              onCheckedChange={() => toggle([item])}
              onPointerMove={keepSearchFocus}
              onPointerLeave={keepSearchFocus}
              onKeyDown={(event) => {
                if (index === 0 && event.key === "ArrowUp") {
                  event.preventDefault();
                  search.current?.focus();
                }
              }}
            >
              <span className="min-w-0 flex-1 truncate text-[14px] font-medium text-foreground!">{item.label}</span>
              {item.connectionName && (
                <span className="max-w-[28%] shrink-0 truncate text-[12.5px] text-muted-foreground!">
                  {item.connectionName}
                </span>
              )}
              <ProviderType {...item} />
            </DropdownMenuCheckboxItem>
          ))}
          {outside > 0 && visible.length > 0 && (
            <p className="px-2.5 py-2.5 text-xs text-muted-foreground">另有 {outside} 个已选库未显示</p>
          )}
          {!visible.length && (needle || !notice) && (
            <div
              role="status"
              className="flex min-h-11 items-center justify-center gap-2 text-[13px] text-muted-foreground"
            >
              {needle ? (
                <>
                  没有找到知识库
                  <button type="button" className="h-11 cursor-pointer text-primary hover:underline" onClick={clear}>
                    清空关键词
                  </button>
                </>
              ) : (
                "暂无可选知识库"
              )}
            </div>
          )}
        </div>
      </section>
    </Content>
  );
}
