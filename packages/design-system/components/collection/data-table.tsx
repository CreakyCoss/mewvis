import type { ReactNode } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import type { Selection, SelectionKey } from "../../hooks/use-selection";
import { cn } from "../../lib/utils";
import { Checkbox } from "../ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../ui/table";

export type TableSort<Column extends string = string> = {
  column: Column;
  direction: "ascending" | "descending";
};

export type DataColumn<Row, Column extends string = string> = {
  id: Column;
  title: string;
  cell: (row: Row) => ReactNode;
  align?: "start" | "end";
  className?: string;
  sortable?: boolean;
};

type DataTableProps<Row, Key extends SelectionKey, Column extends string> = {
  label: string;
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
  columns: readonly DataColumn<Row, Column>[];
  className?: string;
  empty?: ReactNode;
} & (
  | { selection: Selection<Key>; rowLabel: (row: Row) => string; selectAllLabel?: string }
  | { selection?: never; rowLabel?: never; selectAllLabel?: never }
) &
  (
    | { sort?: TableSort<Column>; onSortChange: (sort: TableSort<Column>) => void }
    | { sort?: never; onSortChange?: never }
  );

/** Rows are already filtered, ordered and paged by the caller. */
export function DataTable<Row, Key extends SelectionKey, Column extends string>({
  label,
  rows,
  rowKey,
  columns,
  sort,
  onSortChange,
  selection,
  rowLabel,
  selectAllLabel = "选择当前结果",
  className,
  empty,
}: DataTableProps<Row, Key, Column>) {
  return (
    <Table
      aria-label={label}
      className={cn("text-label pointer-coarse:[&_[role=checkbox]]:after:-inset-[15px]", className)}
    >
      <TableHeader className="bg-surface">
        <TableRow className="hover:bg-transparent">
          {selection && (
            <TableHead scope="col" className="w-10 pl-4">
              <Checkbox
                aria-label={selectAllLabel}
                checked={selection.checked}
                disabled={!rows.length}
                onCheckedChange={(checked) => selection.selectVisible(checked === true)}
              />
            </TableHead>
          )}
          {columns.map(({ id, title, sortable, align, className }) => {
            const direction = sort?.column === id ? sort.direction : undefined;
            const Icon = !direction ? ArrowUpDown : direction === "ascending" ? ArrowUp : ArrowDown;
            return (
              <TableHead
                key={id}
                scope="col"
                aria-sort={direction}
                className={cn(
                  "h-control px-3 text-caption text-muted-foreground first:pl-4 last:pr-4",
                  align === "end" && "text-right",
                  className,
                )}
              >
                {sortable && onSortChange ? (
                  <button
                    type="button"
                    className={cn(
                      "app-control-focus app-touch-target inline-flex min-h-control pointer-coarse:min-h-(--touch-target) cursor-pointer items-center gap-1 rounded-tag hover:text-foreground",
                      direction && "text-foreground",
                    )}
                    onClick={() =>
                      onSortChange({ column: id, direction: direction === "ascending" ? "descending" : "ascending" })
                    }
                  >
                    {title}
                    <Icon aria-hidden className="size-icon-sm" />
                  </button>
                ) : (
                  title
                )}
              </TableHead>
            );
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => {
          const key = rowKey(row);
          const selected = selection?.has(key);
          return (
            <TableRow
              key={key}
              data-state={selected ? "selected" : undefined}
              className="data-[state=selected]:bg-primary-subtle"
            >
              {selection && (
                <TableCell className="pl-4">
                  <Checkbox
                    aria-label={"选择" + rowLabel(row)}
                    checked={selected ?? false}
                    onCheckedChange={(checked) => selection.select(key, checked === true)}
                  />
                </TableCell>
              )}
              {columns.map(({ id, cell, align, className }) => (
                <TableCell
                  key={id}
                  className={cn(
                    "h-[calc(var(--control-height)+1rem)] px-3 first:pl-4 last:pr-4",
                    align === "end" && "text-right tabular-nums",
                    className,
                  )}
                >
                  {cell(row)}
                </TableCell>
              ))}
            </TableRow>
          );
        })}
        {!rows.length && empty && (
          <TableRow className="hover:bg-transparent">
            <TableCell colSpan={columns.length + Number(!!selection)} className="whitespace-normal">
              {empty}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  );
}
