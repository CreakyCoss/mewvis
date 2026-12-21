import { useId, useRef } from "react";
import { Search, X } from "lucide-react";
import { Checkbox } from "design-system/components/ui/checkbox";
import type { ChatResources } from "../core";

type Option = Omit<NonNullable<ChatResources["knowledgeCollections"]>[number], "isDefault" | "description"> & {
  description?: string;
};
type ProviderGroup = {
  key: string;
  name: string;
  providerId?: string;
  providerName?: string;
  items: Option[];
};

export function ProviderType({ group }: { group: ProviderGroup }) {
  if (!group.providerName) return null;
  const colors =
    group.providerId === "builtin"
      ? "bg-primary/9 text-primary"
      : group.providerId === "http-search"
        ? "bg-teal-500/10 text-teal-800 dark:text-teal-300"
        : group.providerId === "weknora"
          ? "bg-amber-500/10 text-amber-800 dark:text-amber-300"
          : "bg-sky-500/10 text-sky-800 dark:text-sky-300";
  return (
    <span
      className={"max-w-[45%] shrink-0 truncate rounded-[5px] px-1.5 py-0.5 text-[12px]/4 font-medium " + colors}
      title={group.providerName}
    >
      {group.providerName}
    </span>
  );
}

type SelectionProps = {
  options: Option[];
  values: string[];
  partial?: Record<string, string[]>;
  onChange: (ids: string[], changed: string[]) => void;
};

export function knowledgeSelection({ options, values, partial = {}, onChange }: SelectionProps, query = "") {
  const needle = query.trim().toLowerCase();
  const available = new Set(options.map(({ value }) => value));
  const selected = new Set(values.filter((id) => available.has(id)));
  const items = needle
    ? options.filter((option) =>
        [option.label, option.description, option.connectionName, option.providerName].some((text) =>
          text?.toLowerCase().includes(needle),
        ),
      )
    : options;
  const grouped = new Map<string, ProviderGroup>();
  for (const item of items) {
    const { connectionKey, connectionName, providerName, providerId } = item;
    const key = connectionKey ?? JSON.stringify([providerId ?? providerName, connectionName]);
    let group = grouped.get(key);
    if (!group) {
      group = { key, name: connectionName ?? providerName ?? "知识库", providerId, providerName, items: [] };
      grouped.set(key, group);
    }
    group.items.push(item);
  }
  const full = (id: string) => selected.has(id) && !partial[id];
  const all = items.every(({ value }) => full(value));
  const update = (ids: string[], enabled: boolean) => {
    const next = new Set(selected);
    for (const key of ids) {
      if (enabled) next.add(key);
      else next.delete(key);
    }
    onChange([...next], ids);
  };
  const groups = Array.from(grouped.values(), (group) => {
    const ids = group.items.map(({ value }) => value);
    const checked = ids.every(full);
    const count = ids.filter((id) => selected.has(id)).length;
    return { ...group, checked, count, toggle: () => update(ids, !checked) };
  });
  return {
    groups,
    items,
    selected,
    full,
    outside: selected.size - items.filter(({ value }) => selected.has(value)).length,
    toggle: (id: string) => update([id], !full(id)),
    bulk: {
      count: items.length,
      all,
      filtered: !!needle,
      toggle: () =>
        update(
          items.map(({ value }) => value),
          !all,
        ),
    },
  };
}

export function KnowledgeSelectAll({
  bulk,
  controls,
}: {
  bulk: ReturnType<typeof knowledgeSelection>["bulk"];
  controls?: string;
}) {
  const { count, all, filtered, toggle } = bulk;
  if (!count) return null;
  return (
    <button
      type="button"
      aria-controls={controls}
      className="shrink-0 rounded-md py-1 text-[13px] font-medium text-primary hover:underline"
      onClick={toggle}
    >
      {all ? (filtered ? "取消全选结果" : "取消全选") : "全选 " + count + (filtered ? " 个结果" : " 个库")}
    </button>
  );
}

type Props = Omit<SelectionProps, "partial" | "onChange"> & {
  onChange: (ids: string[]) => void;
  query: string;
  onQueryChange: (text: string) => void;
  notice?: string;
  onRefresh?: () => void;
};

export function KnowledgeOptions({ options, values, notice, query, onQueryChange, onChange, onRefresh }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const { groups, items, selected, outside, toggle, bulk } = knowledgeSelection({ options, values, onChange }, query);
  const filter = (text: string) => {
    onQueryChange(text);
    list.current?.scrollTo(0, 0);
  };
  const clear = () => {
    filter("");
    search.current?.focus();
  };
  const field = (
    <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-[9px] border border-input px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring/40">
      <Search className="size-4 shrink-0" />
      <input
        ref={search}
        className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
        placeholder="搜索知识库或来源"
        aria-label="搜索知识库"
        autoComplete="off"
        spellCheck={false}
        value={query}
        onChange={(event) => filter(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.nativeEvent.isComposing) event.preventDefault();
          if (event.key !== "Escape" && event.key !== "Tab") event.stopPropagation();
        }}
      />
      {query && (
        <button type="button" aria-label="清除关键词" className="rounded p-1 hover:text-foreground" onClick={clear}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );

  function item({ value, label, connectionName, providerName, description, documentCount }: Option) {
    const title = [label, connectionName, providerName, description].filter(Boolean).join(" · ");
    return (
      <label key={value} className="agent-choice min-h-11 gap-2.5 rounded-[9px] px-3 py-2" title={title}>
        <span className="min-w-0 flex-1 truncate text-[13.5px]/5 font-medium">{label}</span>
        {documentCount != null && <span className="shrink-0 text-xs text-muted-foreground">{documentCount} 篇</span>}
        <Checkbox aria-label={title} checked={selected.has(value)} onCheckedChange={() => toggle(value)} />
      </label>
    );
  }

  return (
    <section aria-label="智能体知识库" className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex shrink-0 items-center gap-4 max-sm:gap-3">
        {field}
        {onRefresh && (
          <button
            type="button"
            aria-label="刷新知识库"
            className="py-2 text-[13px] text-muted-foreground hover:text-foreground"
            onClick={onRefresh}
          >
            刷新
          </button>
        )}
        <KnowledgeSelectAll bulk={bulk} controls={id} />
      </div>
      {notice && (
        <p role="status" className="px-3 py-1.5 text-xs leading-5 text-muted-foreground">
          {notice}
        </p>
      )}
      <div
        ref={list}
        id={id}
        role="group"
        aria-label="可选知识库"
        className="min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain"
      >
        {groups.map((group) => (
          <section key={group.key} aria-label={group.name} className="space-y-1.5">
            <div className="flex min-w-0 items-center gap-2">
              <h3 className="truncate text-sm font-semibold" title={group.name}>
                {group.name}
              </h3>
              <ProviderType group={group} />
              <button
                type="button"
                className="ml-auto shrink-0 py-1 text-xs text-muted-foreground hover:text-primary"
                aria-label={(group.checked ? "取消全选" : "全选") + group.name + "的知识库"}
                onClick={group.toggle}
              >
                {group.checked ? "取消全选" : "全选"} · {group.count}/{group.items.length}
              </button>
            </div>
            <div className={"grid gap-2 " + (group.items.length > 1 ? "sm:grid-cols-2" : "")}>
              {group.items.map(item)}
            </div>
          </section>
        ))}
        {!items.length && (bulk.filtered || !notice) && (
          <div role="status" className="col-span-full py-10 text-center text-[13px] text-muted-foreground">
            {bulk.filtered ? (
              <>
                没有找到知识库
                <button type="button" className="ml-2 text-primary" onClick={clear}>
                  清空搜索
                </button>
              </>
            ) : (
              "暂无可选知识库"
            )}
          </div>
        )}
      </div>
      {bulk.filtered && outside > 0 && (
        <p className="mx-2 shrink-0 border-t px-2 py-2.5 text-[12.5px] text-muted-foreground">
          另外 {outside} 个已选库保持不变
        </p>
      )}
    </section>
  );
}
