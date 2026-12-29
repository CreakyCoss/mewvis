import { useState } from "react";
import { BookPlus, Check, Star } from "lucide-react";
import { Form } from "design-system/components/form";
import { PageLayout } from "design-system/components/layout/page-layout";
import { Section } from "design-system/components/layout/section";
import { SplitView } from "design-system/components/layout/split-view";
import { PageHeader } from "design-system/components/page-header";
import { Item, ItemGroup } from "design-system/components/ui/item";
import { cn } from "design-system/lib/utils";
import { LibraryFields, useLibraryDraft } from "./LibraryFields";
import { Cover, libraryHeader, LibrarySearch, LibraryState, ScopePicker } from "./LibraryParts";
import { spaces, useLibraries, type Draft, type Library } from "./libraries";
import type { ScenarioProps } from "./catalog";

import type { LeaveGuard } from "./useDraftGuard";
type DetailProps = ScenarioProps & {
  current: Library | undefined;
  items: Library[];
  saved: boolean;
  guard: LeaveGuard;
  onSave: (draft: Draft) => void;
  onActivate: () => void;
};

function Detail({ items, current, onSave, guard, saved, scenario, recover, onActivate }: DetailProps) {
  const editor = useLibraryDraft({
    guard,
    items,
    current,
    onSave,
    failNext: scenario === "failSave",
    onFailed: recover,
  });
  const { dirty, pending, failed, submit, requestLeave, reset } = editor;
  const disabled = !!current && !dirty;
  return (
    <>
      <Form
        className="h-full"
        label="知识库信息"
        onActivate={onActivate}
        onSubmit={submit}
        submitLabel={failed ? "重试" : current ? "保存修改" : "创建"}
        submitDisabled={disabled}
        onCancel={() => requestLeave(reset)}
        cancelLabel="还原"
        cancelDisabled={!dirty}
        pending={pending}
        status={
          pending ? (
            "正在保存"
          ) : failed ? (
            "保存失败"
          ) : dirty ? (
            "有未保存的修改"
          ) : saved ? (
            <>
              <Check aria-hidden className="size-icon text-success" />
              已保存
            </>
          ) : null
        }
      >
        <Section
          title={
            <span className="flex min-w-0 items-center gap-3">
              {current ? <Cover item={current} /> : <BookPlus aria-hidden className="size-icon-lg text-primary" />}
              <span className="min-w-0 truncate" title={current?.name}>
                {current?.name ?? "新建知识库"}
              </span>
            </span>
          }
          description={
            current ? current.documents + " 篇文档 · " + current.date + "更新" : "示例数据只保留在本次预览中。"
          }
        >
          <div className="grid min-w-0 grid-cols-1 gap-group border-t pt-group">
            <LibraryFields editor={editor} />
          </div>
        </Section>
      </Form>
      {editor.discard}
    </>
  );
}

export function SplitEditor({ guard, ...preview }: ScenarioProps & { guard: LeaveGuard }) {
  const library = useLibraries();
  // Keep the order stable while editing, even when a record's timestamp changes.
  const { items, rows, filters, setFilters } = library;
  const [active, setActive] = useState<number | null>(items[0]?.id ?? null);
  const [pane, setPane] = useState<"master" | "detail">("master");
  const [saved, setSaved] = useState(false);
  const current = items.find((row) => row.id === active);

  function open(id: number | null) {
    if (id === active) return setPane("detail");
    guard.current?.(() => {
      setActive(id);
      setSaved(false);
      setPane("detail");
    });
  }

  const master = (
    <>
      <div className="sticky top-0 z-10 grid gap-3 border-b bg-card p-3">
        <LibrarySearch value={filters} onChange={setFilters} />
        <ScopePicker value={filters} onChange={setFilters} />
      </div>
      <ItemGroup aria-label="知识库列表" className="gap-1 p-2">
        {rows.map((item) => (
          <Item role="listitem" key={item.id} className="border-0 p-0">
            <button
              type="button"
              aria-current={item.id === active ? "true" : undefined}
              className={cn(
                "app-control-focus flex w-full min-w-0 cursor-pointer items-center gap-2.5 rounded-control p-2.5 text-left hover:bg-muted",
                item.id === active && "bg-primary-subtle text-primary hover:bg-primary-subtle",
              )}
              onClick={() => open(item.id)}
            >
              <Cover item={item} />
              <span className="grid min-w-0 flex-1 gap-1">
                <span className="truncate text-label font-medium" title={item.name}>
                  {item.name}
                </span>
                <span className="text-caption text-muted-foreground">
                  {spaces[item.scope]} · {item.documents} 篇文档
                </span>
              </span>
              {item.favorite && (
                <Star aria-label="已收藏" className="size-icon-sm shrink-0 fill-current text-warning" />
              )}
            </button>
          </Item>
        ))}
      </ItemGroup>
      {!rows.length && <LibraryState kind="filtered" onAction={library.resetFilters} />}
    </>
  );

  return (
    <PageLayout
      inset
      width="full"
      scroll="child"
      header={<PageHeader {...libraryHeader({ items, onCreate: () => open(null) })} />}
    >
      <SplitView
        className="overflow-hidden rounded-panel border"
        detailScroll="child"
        master={master}
        activePane={pane}
        onBack={() => guard.current?.(() => setPane("master"))}
      >
        <Detail
          key={current?.updated ?? "create"}
          current={current}
          {...preview}
          items={items}
          saved={saved}
          guard={guard}
          onActivate={() => setPane("detail")}
          onSave={(draft) => {
            const item = library.save(draft, current);
            setActive(item.id);
            setSaved(true);
          }}
        />
      </SplitView>
    </PageLayout>
  );
}
