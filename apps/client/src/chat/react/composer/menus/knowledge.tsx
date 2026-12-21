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
import { knowledgeSelection, KnowledgeSelectAll, ProviderType } from "../../knowledge-options";
import type { useChatControls } from "../../provider";

type Controls = ReturnType<typeof useChatControls>;
type Selection = ReturnType<typeof knowledgeSelection>;
type Group = Selection["groups"][number];
const heading = "flex min-h-[50px] shrink-0 items-center gap-2.5 border-b px-4 py-2";
const list = "min-h-0 overflow-y-auto overscroll-contain p-1.5";
const menu =
  "flex max-h-[min(448px,var(--radix-dropdown-menu-content-available-height))] flex-col overflow-hidden rounded-2xl p-0";
const status = "px-4 py-6 text-center text-[13px] text-muted-foreground";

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

function LibraryChoices({ group, selection, onBack }: { group: Group; selection: Selection; onBack?: () => void }) {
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
          aria-label={(group.checked ? "取消全选" : "全选") + group.name + "的知识库"}
          onClick={group.toggle}
        >
          {group.checked ? "取消全选" : "全选"}
        </button>
      </div>
      <div role="group" aria-label={group.name + "的知识库"} className={list}>
        {group.items.map((item) => (
          <DropdownMenuCheckboxItem
            key={item.value}
            textValue={item.label}
            title={[item.label, item.description].filter(Boolean).join(" · ")}
            className="knowledge-menu-option knowledge-base-check min-h-11 cursor-pointer gap-2 py-2 pr-3 pl-9 focus:bg-muted"
            checked={
              selection.selected.has(item.value) && !selection.full(item.value)
                ? "indeterminate"
                : selection.full(item.value)
            }
            onSelect={(event) => event.preventDefault()}
            onCheckedChange={() => selection.toggle(item.value)}
          >
            <span className="knowledge-menu-label min-w-0 flex-1 truncate text-[13.5px]">{item.label}</span>
            {item.documentCount != null && (
              <span className="shrink-0 text-xs font-normal text-muted-foreground">{item.documentCount} 篇</span>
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
  const partial = controls.options.knowledgeDocumentIds ?? {};
  const selection = knowledgeSelection({
    options: controls.resources.knowledgeCollections ?? [],
    partial,
    values: controls.options.selectedKnowledgeCollectionIds,
    onChange: (selectedKnowledgeCollectionIds, changed) => {
      const knowledgeDocumentIds = { ...partial };
      for (const key of changed) delete knowledgeDocumentIds[key];
      controls.updateOptions({ selectedKnowledgeCollectionIds, knowledgeDocumentIds });
    },
  });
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
        <span className="knowledge-menu-label min-w-0 truncate text-[14px] font-medium">{name}</span>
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
      "flex min-h-12 min-w-0 flex-1 cursor-pointer gap-2 bg-transparent py-2 pr-2 pl-10 text-foreground focus:bg-transparent focus:text-foreground data-open:bg-transparent data-open:text-foreground [&>svg]:ml-0";
    return (
      <div key={key} className="knowledge-base-row relative flex rounded-[9px] hover:bg-muted focus-within:bg-muted">
        <DropdownMenuCheckboxItem
          aria-label={[name, providerName, "全部知识库"].filter(Boolean).join("，")}
          checked={checked || (count > 0 && "indeterminate")}
          textValue={name}
          onSelect={(event) => event.preventDefault()}
          onCheckedChange={group.toggle}
          title={checked ? "取消全选此供应商" : "全选此供应商"}
          className="knowledge-menu-option knowledge-base-check absolute! inset-y-0 left-0 z-10 w-10 cursor-pointer p-0"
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
                <LibraryChoices group={group} selection={selection} />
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
        <LibraryChoices group={active} selection={selection} onBack={() => setLevel(undefined)} />
      ) : (
        <section aria-label="会话知识库" className="flex min-h-0 flex-col">
          <div className={heading}>
            {onBack && <Back label="返回对话设置" onBack={onBack} />}
            <h2 className="text-[15px] font-semibold">知识库</h2>
            <span role="status" className="mr-auto text-[12.5px] text-muted-foreground">
              已选 {selection.selected.size} 个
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
            <KnowledgeSelectAll bulk={selection.bulk} />
          </div>
          {notice && (
            <p role="status" className={selection.items.length ? "px-4 pt-2 text-xs text-muted-foreground" : status}>
              {notice}
            </p>
          )}
          <div className={list}>
            {selection.groups.map(row)}
            {!selection.items.length && !notice && <p className={status}>暂无可选知识库</p>}
          </div>
        </section>
      )}
    </Content>
  );
}
