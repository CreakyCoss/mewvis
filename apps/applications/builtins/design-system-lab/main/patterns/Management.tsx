import { useRef, useState, type MouseEvent } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { DataTable, type DataColumn } from "design-system/components/collection/data-table";
import { SelectionList } from "design-system/components/collection/selection-list";
import { ConfirmDialog } from "design-system/components/confirm-dialog";
import { CollectionPage } from "design-system/components/layout/collection-page";
import { Button } from "design-system/components/ui/button";
import { Spinner } from "design-system/components/ui/spinner";
import { useSelection } from "design-system/hooks/use-selection";
import { LibraryDialog } from "./LibraryFields";
import {
  Favorite,
  libraryHeader,
  LibrarySkeleton,
  LibraryState,
  LibrarySearch,
  LibraryFilters,
  ListSort,
  RowTitle,
  ScopeLabel,
} from "./LibraryParts";
import { initialSort, rowKey, rowLabel, sortLibraries, spaces, useLibraries, type Library } from "./libraries";

import type { ScenarioProps } from "./catalog";

export function Management({ scenario, recover }: ScenarioProps) {
  const library = useLibraries(scenario === "empty");
  const { items, filters, setFilters } = library;
  const [sort, setSort] = useState(initialSort);
  const rows = sortLibraries(library.rows, sort);
  const selection = useSelection({ visibleKeys: rows.map(rowKey) });
  const [editing, edit] = useState<Library | "new" | null>(null);
  const trigger = useRef<HTMLElement | null>(null);
  // The empty-state action is replaced by the header action after the first save.
  const createButton = useRef<HTMLButtonElement>(null);
  const [removing, setRemoving] = useState(false);
  const [message, setMessage] = useState("");
  const count = selection.visible.length;
  const unavailable = scenario === "loading" || scenario === "error" || scenario === "denied";
  function open(event: MouseEvent<HTMLButtonElement>, item: Library) {
    trigger.current = event.currentTarget;
    edit(item);
  }
  const actions = (item: Library) => (
    <div className="flex items-center justify-end gap-0.5">
      <Favorite item={item} onClick={() => library.toggleFavorite(item.id)} />
      <Button
        variant="ghost"
        size="icon-sm"
        title="编辑"
        aria-label={"编辑" + item.name}
        className="text-muted-foreground"
        onClick={(event) => open(event, item)}
      >
        <Pencil aria-hidden />
      </Button>
    </div>
  );
  const columns: DataColumn<Library>[] = [
    {
      id: "name",
      title: "名称",
      sortable: true,
      cell: (item) => <RowTitle item={item} onClick={(event) => open(event, item)} />,
    },
    { id: "scope", title: "范围", className: "w-24", cell: (item) => <ScopeLabel item={item} /> },
    {
      id: "documents",
      title: "文档数",
      sortable: true,
      className: "w-24",
      align: "end",
      cell: (item) => item.documents,
    },
    {
      id: "updated",
      title: "最近更新",
      sortable: true,
      className: "w-32",
      cell: (item) => <span className="text-muted-foreground">{item.date}</span>,
    },
    { id: "actions", title: "操作", align: "end", className: "w-28 pointer-coarse:w-32", cell: actions },
  ];
  const shared = { rows, rowKey, rowLabel, selection, label: "知识库" };
  const ready = !unavailable && items.length > 0;
  const bulkActions = (
    <Button size="sm" variant="destructive" disabled={!count} onClick={() => setRemoving(true)}>
      <Trash2 aria-hidden />
      {count ? "移除 " + count + " 项" : "移除可见项"}
    </Button>
  );
  const footerActions =
    scenario === "refreshing" ? (
      <span role="status" className="flex items-center gap-1.5">
        <Spinner aria-hidden />
        正在刷新
      </span>
    ) : rows.length > 0 && (filters.query || filters.scope !== "all" || filters.favorites) ? (
      <Button variant="link" size="sm" onClick={library.resetFilters}>
        重置筛选
      </Button>
    ) : (
      <span role="status" className="truncate text-muted-foreground">
        {message}
      </span>
    );

  return (
    <>
      <CollectionPage
        label="知识库"
        header={libraryHeader({
          items: unavailable ? [] : items,
          onCreate: () => edit("new"),
          createRef: createButton,
          disabled: unavailable,
        })}
        search={ready && <LibrarySearch value={filters} onChange={setFilters} />}
        filters={ready && <LibraryFilters value={filters} onChange={setFilters} />}
        busy={scenario === "loading" || scenario === "refreshing"}
        selection={ready ? selection : undefined}
        bulkActions={bulkActions}
        status={
          ready ? (
            <span>
              显示 {rows.length} / {items.length} 个知识库
            </span>
          ) : null
        }
        footerActions={ready && footerActions}
        views={
          ready
            ? {
                table: (
                  <DataTable
                    {...shared}
                    columns={columns}
                    className="min-w-[40rem] table-fixed"
                    sort={sort}
                    onSortChange={({ column, direction }) => {
                      if (column === "name" || column === "documents" || column === "updated")
                        setSort({ column, direction });
                    }}
                  />
                ),
                list: (
                  <SelectionList
                    {...shared}
                    actions={actions}
                    headerActions={<ListSort sort={sort} onChange={setSort} />}
                    renderItem={(item) => (
                      <RowTitle
                        item={item}
                        onClick={(event) => open(event, item)}
                        meta={
                          <>
                            {spaces[item.scope]} · {item.documents} 篇文档
                            <span className="pattern-date"> · {item.date}</span>
                          </>
                        }
                      />
                    )}
                  />
                ),
              }
            : undefined
        }
      >
        {scenario === "loading" ? (
          <LibrarySkeleton />
        ) : scenario === "error" || scenario === "denied" ? (
          <LibraryState kind={scenario} onAction={recover} />
        ) : !items.length ? (
          <LibraryState kind="empty" actionRef={createButton} onAction={() => edit("new")} />
        ) : !rows.length ? (
          <LibraryState kind="filtered" onAction={library.resetFilters} />
        ) : null}
      </CollectionPage>
      {editing && (
        <LibraryDialog
          items={items}
          current={editing === "new" ? undefined : editing}
          trigger={editing === "new" ? createButton : trigger}
          onClose={() => edit(null)}
          failNext={scenario === "failSave"}
          onFailed={recover}
          onSave={(draft) => {
            const saved = library.save(draft, editing === "new" ? undefined : editing);
            setMessage((editing === "new" ? "已创建" : "已保存") + "「" + saved.name + "」");
            edit(null);
            if (scenario === "empty") recover();
          }}
        />
      )}
      <ConfirmDialog
        open={removing}
        title={"移除 " + count + " 个知识库？"}
        confirmLabel="确认移除"
        destructive
        description={
          <>
            将从本次预览中移除
            {count === 1
              ? "「" + rows.find((item) => selection.has(item.id))?.name + "」"
              : "当前结果中选中的 " + count + " 项"}
            。{selection.hiddenCount > 0 && "另有 " + selection.hiddenCount + " 项未显示，将保留并继续选中。"}
            重置示例可以恢复数据。
          </>
        }
        onCancel={() => setRemoving(false)}
        onConfirm={() => {
          library.remove(selection.visible);
          selection.selectVisible(false);
          setRemoving(false);
          setMessage("已移除 " + count + " 项");
        }}
      />
    </>
  );
}
