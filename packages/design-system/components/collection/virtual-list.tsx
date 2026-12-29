import { useLayoutEffect, useRef, useState, type Key, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { virtualWindow } from "../../lib/virtual-window";

type VirtualListProps<Row> = {
  label: string;
  rows: readonly Row[];
  rowKey: (row: Row) => Key;
  renderItem: (row: Row, index: number) => ReactNode;
  /** Fixed row height in CSS pixels, including separators. */
  itemHeight: number;
  overscan?: number;
  empty?: ReactNode;
  className?: string;
};

/** Window a fixed-height list. Keep a focused row mounted when a pointer scrolls it out of view. */
export function VirtualList<Row>({
  label,
  rows,
  rowKey,
  renderItem,
  itemHeight,
  overscan = 4,
  empty,
  className,
}: VirtualListProps<Row>) {
  const root = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(0);
  const [viewport, setViewport] = useState(0);
  const [focused, setFocused] = useState<number>();
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const measure = () => {
      setViewport(el.clientHeight);
      setOffset(el.scrollTop);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const { start, end, height } = virtualWindow(rows.length, itemHeight, viewport, offset, overscan);
  const indices = Array.from({ length: end - start }, (_, i) => start + i);
  if (focused !== undefined && focused < rows.length) {
    if (focused < start) indices.unshift(focused);
    else if (focused >= end) indices.push(focused);
  }
  return (
    <div
      ref={root}
      data-slot="virtual-list"
      role="list"
      aria-label={label}
      tabIndex={0}
      onScroll={(event) => setOffset(event.currentTarget.scrollTop)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(undefined);
      }}
      className={cn(
        "app-control-focus h-72 min-h-0 min-w-0 overflow-auto overscroll-contain rounded-control",
        className,
      )}
    >
      {rows.length ? (
        <div role="presentation" className="relative min-w-0" style={{ height }}>
          {indices.map((index) => {
            const row = rows[index]!;
            return (
              <div
                key={rowKey(row)}
                role="listitem"
                aria-posinset={index + 1}
                aria-setsize={rows.length}
                onFocus={() => setFocused(index)}
                style={{ height: itemHeight, top: index * itemHeight }}
                className="absolute inset-x-0 min-w-0"
              >
                {renderItem(row, index)}
              </div>
            );
          })}
        </div>
      ) : (
        empty
      )}
    </div>
  );
}
