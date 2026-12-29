import type { ReactNode } from "react";
import type { Selection, SelectionKey } from "../../hooks/use-selection";
import { cn } from "../../lib/utils";
import { Checkbox } from "../ui/checkbox";
import { Item, ItemActions, ItemContent, ItemGroup } from "../ui/item";

type DataListProps<Row, Key extends SelectionKey> = {
  label: string;
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
  renderItem: (row: Row) => ReactNode;
  actions?: (row: Row) => ReactNode;
  empty?: ReactNode;
  className?: string;
} & (
  | { selection: Selection<Key>; rowLabel: (row: Row) => string; selectAllLabel?: string; headerActions?: ReactNode }
  | { selection?: never; rowLabel?: never; selectAllLabel?: never; headerActions?: never }
);

/** Selection, primary content and row actions have separate focus targets. */
export function DataList<Row, Key extends SelectionKey>({
  label,
  rows,
  rowKey,
  rowLabel,
  selection,
  selectAllLabel = "选择当前结果",
  headerActions,
  renderItem,
  actions,
  empty,
  className,
}: DataListProps<Row, Key>) {
  return (
    <div
      data-slot={selection ? "selection-list" : "data-list"}
      className={cn(
        "@container/selection min-w-0 text-label pointer-coarse:[&_[role=checkbox]]:after:-inset-[15px]",
        className,
      )}
    >
      {selection && (
        <div className="flex min-h-control flex-wrap items-center justify-between gap-x-2 border-b bg-surface px-4 text-caption text-muted-foreground">
          <label className="app-touch-target flex min-h-control pointer-coarse:min-h-(--touch-target) cursor-pointer items-center gap-3">
            <Checkbox
              aria-label={selectAllLabel}
              checked={selection.checked}
              disabled={!rows.length}
              onCheckedChange={(checked) => selection.selectVisible(checked === true)}
            />
            {selectAllLabel}
          </label>
          {headerActions}
        </div>
      )}
      {!rows.length && empty ? (
        empty
      ) : (
        <ItemGroup aria-label={label} className="gap-0">
          {rows.map((row) => {
            const key = rowKey(row);
            const selected = selection?.has(key);
            return (
              <Item
                key={key}
                role="listitem"
                data-state={selected ? "selected" : undefined}
                className={cn(
                  "flex-nowrap gap-3 rounded-none border-0 border-border px-0 py-2 text-label not-last:border-b @max-[30rem]/selection:gap-2",
                  selection &&
                    "px-4 @max-[30rem]/selection:ps-3.5 @max-[30rem]/selection:pe-1.5 hover:bg-muted/50 data-[state=selected]:bg-primary-subtle",
                )}
              >
                {selection && (
                  <Checkbox
                    aria-label={"选择" + rowLabel(row)}
                    checked={selected ?? false}
                    onCheckedChange={(checked) => selection.select(key, checked === true)}
                  />
                )}
                <ItemContent className="min-w-0">{renderItem(row)}</ItemContent>
                {actions && <ItemActions className="shrink-0 gap-1">{actions(row)}</ItemActions>}
              </Item>
            );
          })}
        </ItemGroup>
      )}
    </div>
  );
}

export { DataList as SelectionList };
