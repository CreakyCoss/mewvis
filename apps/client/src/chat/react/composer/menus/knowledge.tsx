import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuPortal,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "design-system/components/ui/dropdown-menu";
import type { useChatControls } from "../../provider";

type Controls = ReturnType<typeof useChatControls>;
type Library = NonNullable<Controls["resources"]["knowledgeCollections"]>[number];
type Group = ReturnType<typeof menuChoices>["groups"][number];
const heading = "flex min-h-[50px] shrink-0 items-center gap-2.5 border-b px-4 py-2";
const list = "min-h-0 overflow-y-auto overscroll-contain p-1.5";
const menu =
  "flex max-h-[min(448px,var(--radix-dropdown-menu-content-available-height))] flex-col overflow-hidden rounded-2xl p-0";
const status = "px-4 py-6 text-center text-[13px] text-muted-foreground";

// DropdownMenuCheckboxItem renders its indicator before the label.
const checkbox = [
  "cursor-pointer focus:text-foreground",
  "*:first:right-auto *:first:left-2.5 *:first:size-4 *:first:rounded-[4px] *:first:border *:first:border-muted-foreground/45",
  "not-aria-[checked=false]:*:first:border-primary not-aria-[checked=false]:*:first:bg-primary",
  "[&_svg]:size-3! [&_svg]:stroke-primary-foreground [&_svg]:stroke-[3.2]",
  "aria-[checked=mixed]:[&_svg]:hidden aria-[checked=mixed]:[&>span>span]:h-0.5 aria-[checked=mixed]:[&>span>span]:w-[9px] aria-[checked=mixed]:[&>span>span]:bg-primary-foreground",
].join(" ");

function menuChoices({ resources, options, updateOptions }: Controls) {
  const libraries = resources.knowledgeCollections ?? [];
  const ids = libraries.map((library) => library.value);
  const available = new Set(ids);
  const selected = new Set(options.selectedKnowledgeCollectionIds.filter((id) => available.has(id)));
  const documents = options.knowledgeDocumentIds ?? {};

  // A document-scoped library counts as selected, but its checkbox remains mixed.
  function choice(values: string[]) {
    const count = values.filter((id) => selected.has(id)).length;
    const all = values.every((id) => selected.has(id) && !documents[id]);
    const toggle = () => {
      const next = new Set(selected);
      const knowledgeDocumentIds = { ...documents };
      for (const id of values) {
        if (all) next.delete(id);
        else next.add(id);
        delete knowledgeDocumentIds[id];
      }
      updateOptions({ selectedKnowledgeCollectionIds: [...next], knowledgeDocumentIds });
    };
    const checked = count > 0 && !all ? "indeterminate" : all;
    return { count, all, checked, toggle } as const;
  }

  const connections = new Map<string, Library[]>();
  for (const library of libraries) {
    const { connectionKey, connectionName, providerId, providerName } = library;
    const key = connectionKey ?? JSON.stringify([providerId ?? providerName, connectionName]);
    const group = connections.get(key);
    if (group) group.push(library);
    else connections.set(key, [library]);
  }
  const groups = Array.from(connections, ([key, entries]) => {
    const { connectionName, providerId, providerName } = entries[0];
    return {
      key,
      name: connectionName ?? providerName ?? "知识库",
      providerId,
      providerName,
      ...choice(entries.map(({ value }) => value)),
      items: entries.map((entry) => ({ ...entry, ...choice([entry.value]) })),
    };
  });
  return { groups, total: libraries.length, ...choice(ids) };
}

function ProviderType({ group }: { group: Group }) {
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

function Back({ label, onBack }: { label: string; onBack: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onBack}
      className="-ml-2 rounded-md p-1.5 text-muted-foreground hover:bg-muted"
    >
      <ChevronLeft className="size-4" />
    </button>
  );
}

function LibraryChoices({ group, onBack }: { group: Group; onBack?: () => void }) {
  return (
    <>
      <div className={heading}>
        {onBack && <Back label="返回供应商" onBack={onBack} />}
        <h3 className="min-w-0 truncate text-[14px] font-semibold" title={group.name}>
          {group.name}
        </h3>
        <ProviderType group={group} />
        <button
          type="button"
          className="ml-auto shrink-0 py-1 text-[13px] font-medium text-primary hover:underline"
          aria-label={(group.all ? "取消全选" : "全选") + group.name + "的知识库"}
          onClick={group.toggle}
        >
          {group.all ? "取消全选" : "全选"}
        </button>
      </div>
      <div role="group" aria-label={group.name + "的知识库"} className={list}>
        {group.items.map((item) => (
          <DropdownMenuCheckboxItem
            key={item.value}
            textValue={item.label}
            title={[item.label, item.description].filter(Boolean).join(" · ")}
            className={checkbox + " min-h-11 gap-2 py-2 pr-3 pl-9 focus:bg-muted"}
            checked={item.checked}
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={item.toggle}
          >
            <span className="min-w-0 flex-1 truncate text-[13.5px] text-foreground!">{item.label}</span>
            {item.documentCount != null && (
              <span className="shrink-0 text-xs font-normal text-muted-foreground!">{item.documentCount} 篇</span>
            )}
          </DropdownMenuCheckboxItem>
        ))}
      </div>
    </>
  );
}

export function ChatKnowledgeMenu({ controls, onBack }: { controls: Controls; onBack?: () => void }) {
  const [level, setLevel] = useState<string>();
  const [padding, setPadding] = useState<{ left: number; right: number }>();
  const [panel, setPanel] = useState<HTMLDivElement | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const notice = controls.resources.knowledgeNotice;
  const selection = menuChoices(controls);
  const active = selection.groups.find((group) => group.key === level);
  const Content = onBack ? DropdownMenuContent : DropdownMenuSubContent;
  useEffect(() => {
    if (!panel) {
      setLevel(undefined);
      return;
    }
    if (onBack) return;
    const measure = () => {
      const box = panel.getBoundingClientRect();
      const left = panel.dataset.side === "left";
      const rightSpace = window.innerWidth - box.right;
      // Reserve the side occupied by the model menu. Drill down in place if space is tight.
      if ((left ? box.left : rightSpace) < 322) setPadding(undefined);
      else setPadding({ left: left ? 12 : box.left, right: left ? rightSpace : 12 });
    };
    const frame = requestAnimationFrame(measure);
    window.addEventListener("resize", measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
    };
  }, [onBack, panel]);

  function row(group: Group) {
    const { key, name, providerName, count, checked, items } = group;
    const title = [name, providerName].filter(Boolean).join(" · ");
    const info = (
      <>
        <span className="min-w-0 truncate text-[14px] font-medium text-foreground!">{name}</span>
        <ProviderType group={group} />
        <span
          className={
            "ml-auto shrink-0 text-xs font-normal tabular-nums " + (count ? "text-primary" : "text-muted-foreground")
          }
        >
          {count}/{items.length}
        </span>
      </>
    );
    const triggerClass =
      "flex min-h-12 min-w-0 flex-1 cursor-pointer gap-2 bg-transparent py-2 pr-2 pl-10 text-foreground focus:bg-transparent focus:text-foreground data-open:bg-transparent data-open:text-foreground [&>svg]:ml-0 [&>svg]:text-muted-foreground!";
    return (
      <div
        key={key}
        className="relative flex rounded-[9px] hover:bg-muted focus-within:bg-muted has-data-[state=open]:bg-muted"
      >
        <DropdownMenuCheckboxItem
          aria-label={[name, providerName, "全部知识库"].filter(Boolean).join("，")}
          checked={checked}
          textValue={name}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={group.toggle}
          title={group.all ? "取消全选此供应商" : "全选此供应商"}
          className={checkbox + " absolute! inset-y-0 left-0 z-10 w-10 p-0"}
        />
        {padding ? (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger
              className={triggerClass}
              title={title}
              textValue={name}
              onPointerLeave={(event) => {
                const next = event.relatedTarget;
                if (
                  next instanceof Element &&
                  next.closest('[role="menu"]')?.id === event.currentTarget.getAttribute("aria-controls")
                )
                  event.preventDefault();
              }}
            >
              {info}
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent
                className={menu + " w-[302px]"}
                aria-label={name + "的知识库"}
                sideOffset={10}
                collisionPadding={{ ...padding, top: 12, bottom: 12 }}
              >
                <LibraryChoices group={group} />
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
        ) : (
          <DropdownMenuItem
            title={title}
            className={triggerClass}
            textValue={name}
            aria-haspopup="menu"
            onSelect={(event) => {
              event.preventDefault();
              setLevel(key);
            }}
          >
            {info}
            <ChevronRight className="size-4" />
          </DropdownMenuItem>
        )}
      </div>
    );
  }

  return (
    <Content
      ref={setPanel}
      collisionPadding={onBack ? 10 : { top: 10, bottom: 64, left: 10, right: 10 }}
      sideOffset={onBack ? 5 : 13}
      className={menu + " w-[min(334px,calc(100vw-24px))]"}
      onEscapeKeyDown={(event) => {
        if (active || onBack) {
          event.preventDefault();
          if (active) setLevel(undefined);
          else onBack?.();
        }
      }}
    >
      {active ? (
        <LibraryChoices group={active} onBack={() => setLevel(undefined)} />
      ) : (
        <section aria-label="会话知识库" className="flex min-h-0 flex-col">
          <div className={heading}>
            {onBack && <Back label="返回对话设置" onBack={onBack} />}
            <h2 className="text-[15px] font-semibold">知识库</h2>
            <span role="status" className="mr-auto text-[12.5px] text-muted-foreground">
              已选 {selection.count} 个
            </span>
            <button
              type="button"
              className="shrink-0 py-1 text-[13px] text-muted-foreground hover:text-foreground"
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
            {selection.total > 0 && (
              <button
                type="button"
                className="shrink-0 rounded-md py-1 text-[13px] font-medium text-primary hover:underline"
                onClick={selection.toggle}
              >
                {selection.all ? "取消全选" : "全选 " + selection.total + " 个库"}
              </button>
            )}
          </div>
          {notice && (
            <p role="status" className={selection.total ? "px-4 pt-2 text-xs text-muted-foreground" : status}>
              {notice}
            </p>
          )}
          <div className={list}>
            {selection.groups.map(row)}
            {!selection.total && !notice && <p className={status}>暂无可选知识库</p>}
          </div>
        </section>
      )}
    </Content>
  );
}
