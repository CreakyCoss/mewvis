import { useId, useRef } from "react";
import { Search, X } from "lucide-react";
import { Checkbox } from "design-system/components/ui/checkbox";
import type { KnowledgeOption } from "@/knowledge/retrieval";

type Props = {
  options: KnowledgeOption[];
  values: string[];
  onChange: (ids: string[]) => void;
  query: string;
  onQueryChange: (text: string) => void;
  notice?: string;
  onRefresh: () => void;
};

function providerColors(providerId: string) {
  switch (providerId) {
    case "builtin":
      return "bg-primary/9 text-primary";
    case "http-search":
      return "bg-teal-500/10 text-teal-800 dark:text-teal-300";
    case "weknora":
      return "bg-amber-500/10 text-amber-800 dark:text-amber-300";
    default:
      return "bg-sky-500/10 text-sky-800 dark:text-sky-300";
  }
}

export function AgentKnowledgeBinding({ options, values, notice, query, onQueryChange, onChange, onRefresh }: Props) {
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const id = useId();
  const needle = query.trim().toLowerCase();
  const available = new Set(options.map(({ value }) => value));
  const selected = new Set(values.filter((value) => available.has(value)));
  const visible = needle
    ? options.filter(({ label, description, connectionName, providerName }) =>
        [label, description, connectionName, providerName].some((text) => text?.toLowerCase().includes(needle)),
      )
    : options;
  const visibleIds = visible.map(({ value }) => value);
  const all = visibleIds.every((value) => selected.has(value));
  const outside = selected.size - visibleIds.filter((value) => selected.has(value)).length;

  const groups = new Map<string, KnowledgeOption[]>();
  for (const option of visible) {
    const group = groups.get(option.connectionKey);
    if (group) group.push(option);
    else groups.set(option.connectionKey, [option]);
  }

  // A search only narrows the targets of this edit. Keep selections outside it.
  function toggle(ids: string[]) {
    const remove = ids.every((value) => selected.has(value));
    const next = new Set(selected);
    for (const value of ids) {
      if (remove) next.delete(value);
      else next.add(value);
    }
    onChange([...next]);
  }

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

  function item({ value, label, connectionName, providerName, description, documentCount }: KnowledgeOption) {
    const title = [label, connectionName, providerName, description].filter(Boolean).join(" · ");
    return (
      <label key={value} className="agent-choice min-h-11 gap-2.5 rounded-[9px] px-3 py-2" title={title}>
        <span className="min-w-0 flex-1 truncate text-[13.5px]/5 font-medium">{label}</span>
        {documentCount != null && <span className="shrink-0 text-xs text-muted-foreground">{documentCount} 篇</span>}
        <Checkbox aria-label={title} checked={selected.has(value)} onCheckedChange={() => toggle([value])} />
      </label>
    );
  }

  return (
    <section aria-label="智能体知识库" className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex shrink-0 items-center gap-4 max-sm:gap-3">
        {field}
        <button
          type="button"
          aria-label="刷新知识库"
          className="py-2 text-[13px] text-muted-foreground hover:text-foreground"
          onClick={onRefresh}
        >
          刷新
        </button>
        {visible.length > 0 && (
          <button
            type="button"
            aria-controls={id}
            className="shrink-0 rounded-md py-1 text-[13px] font-medium text-primary hover:underline"
            onClick={() => toggle(visibleIds)}
          >
            {all ? (needle ? "取消全选结果" : "取消全选") : "全选 " + visible.length + (needle ? " 个结果" : " 个库")}
          </button>
        )}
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
        {Array.from(groups, ([key, items]) => {
          const { connectionName, providerId, providerName } = items[0];
          const ids = items.map(({ value }) => value);
          const count = ids.filter((value) => selected.has(value)).length;
          const action = count === ids.length ? "取消全选" : "全选";
          return (
            <section key={key} aria-label={connectionName} className="space-y-1.5">
              <div className="flex min-w-0 items-center gap-2">
                <h3 className="truncate text-sm font-semibold" title={connectionName}>
                  {connectionName}
                </h3>
                {providerName && (
                  <span
                    className={
                      "max-w-[45%] shrink-0 truncate rounded-[5px] px-1.5 py-0.5 text-[12px]/4 font-medium " +
                      providerColors(providerId)
                    }
                    title={providerName}
                  >
                    {providerName}
                  </span>
                )}
                <button
                  type="button"
                  className="ml-auto shrink-0 py-1 text-xs text-muted-foreground hover:text-primary"
                  aria-label={action + connectionName + "的知识库"}
                  onClick={() => toggle(ids)}
                >
                  {action} · {count}/{items.length}
                </button>
              </div>
              <div className={"grid gap-2 " + (items.length > 1 ? "sm:grid-cols-2" : "")}>{items.map(item)}</div>
            </section>
          );
        })}
        {!visible.length && (needle || !notice) && (
          <div role="status" className="col-span-full py-10 text-center text-[13px] text-muted-foreground">
            {needle ? (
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
      {needle && outside > 0 && (
        <p className="mx-2 shrink-0 border-t px-2 py-2.5 text-[12.5px] text-muted-foreground">
          另外 {outside} 个已选库保持不变
        </p>
      )}
    </section>
  );
}
