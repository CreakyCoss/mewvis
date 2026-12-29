import { useId, useRef, useState, type KeyboardEvent } from "react";
import { ChevronRight } from "lucide-react";
import { treePath, visibleTree, type TreeNode } from "../../lib/tree";
import { cn } from "../../lib/utils";

export type { TreeNode };

type TreeProps = {
  label: string;
  nodes: readonly TreeNode[];
  value?: string | undefined;
  onChange: (id: string) => void;
  defaultExpanded?: readonly string[];
  className?: string;
};

/** Arrow keys explore the tree without committing a selection. Enter or Space selects. */
export function Tree({ label, nodes, value, onChange, defaultExpanded, className }: TreeProps) {
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(
    () =>
      new Set(
        defaultExpanded ??
          treePath(nodes, value)
            .slice(0, -1)
            .map((node) => node.id),
      ),
  );
  const [cursor, setCursor] = useState(value);
  const rows = visibleTree(nodes, expanded);
  const active = rows.find((row) => row.node.id === cursor) ?? rows.find((row) => row.node.id === value) ?? rows[0];
  const position = active ? rows.indexOf(active) : -1;
  const find = useRef({ at: 0, text: "" });
  function toggle(key: string) {
    setExpanded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }
  function move(index: number) {
    const row = rows[index];
    if (!row) return;
    setCursor(row.node.id);
    root.current?.children[index]?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!active || event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const { node, parent } = active;
    const rtl = getComputedStyle(event.currentTarget).direction === "rtl";
    switch (event.key) {
      case "Home":
        move(0);
        break;
      case "End":
        move(rows.length - 1);
        break;
      case "ArrowDown":
        move(position + 1);
        break;
      case "ArrowUp":
        move(position - 1);
        break;
      case rtl ? "ArrowLeft" : "ArrowRight":
        if (node.children?.length) {
          if (expanded.has(node.id)) move(position + 1);
          else toggle(node.id);
        }
        break;
      case rtl ? "ArrowRight" : "ArrowLeft":
        if (expanded.has(node.id) && node.children?.length) toggle(node.id);
        else if (parent !== undefined) move(rows.findIndex((row) => row.node.id === parent));
        break;
      case "Enter":
      case " ":
        if (!node.disabled && !event.repeat) onChange(node.id);
        break;
      default: {
        if (event.key.length !== 1) return;
        const text = (event.timeStamp - find.current.at < 600 ? find.current.text : "") + event.key.toLocaleLowerCase();
        find.current = { text, at: event.timeStamp };
        for (let offset = 1; offset <= rows.length; offset++) {
          const index = (position + offset) % rows.length;
          if (rows[index]?.node.label.toLocaleLowerCase().startsWith(text)) {
            move(index);
            break;
          }
        }
      }
    }
    event.preventDefault();
  }
  return (
    <div
      ref={root}
      data-slot="tree"
      role="tree"
      aria-label={label}
      tabIndex={0}
      aria-activedescendant={active && id + "-" + position}
      onFocus={(event) => {
        const row = event.currentTarget.children[position];
        if (row && event.currentTarget.scrollHeight > event.currentTarget.clientHeight) {
          row.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      }}
      onKeyDown={handleKey}
      className={cn(
        "group/tree app-control-focus grid min-w-0 grid-cols-1 content-start gap-0.5 overflow-auto overscroll-contain rounded-control p-1",
        className,
      )}
    >
      {rows.map(({ node, level, position: pos, size }, index) => {
        const branch = !!node.children?.length;
        const open = expanded.has(node.id);
        return (
          <div
            key={node.id}
            role="treeitem"
            id={id + "-" + index}
            aria-level={level}
            aria-setsize={size}
            aria-posinset={pos}
            aria-selected={node.id === value}
            aria-expanded={branch ? open : undefined}
            aria-disabled={node.disabled}
            data-active={index === position || undefined}
            className="group/row flex min-h-control min-w-0 cursor-pointer items-center gap-1 rounded-control pe-2 text-label hover:bg-muted aria-disabled:cursor-default aria-selected:bg-primary-subtle aria-selected:text-primary data-active:group-focus-visible/tree:ring-2 data-active:group-focus-visible/tree:ring-ring data-active:group-focus-visible/tree:ring-inset pointer-coarse:min-h-(--touch-target)"
            style={{ paddingInlineStart: "min(" + (level - 1) * 1.125 + "rem, 45%)" }}
            onClick={(event) => {
              root.current?.focus({ preventScroll: true });
              setCursor(node.id);
              if (branch && (event.target as Element).closest("[data-tree-toggle]")) toggle(node.id);
              else if (!node.disabled) onChange(node.id);
            }}
          >
            <span
              data-tree-toggle
              aria-hidden
              className="grid size-6 shrink-0 place-items-center rounded-control pointer-coarse:size-(--touch-target)"
            >
              {branch && (
                <ChevronRight
                  className={cn("size-icon text-muted-foreground", open ? "rotate-90" : "rtl:rotate-180")}
                />
              )}
            </span>
            {node.icon && (
              <span aria-hidden className="shrink-0 [&_svg]:size-icon">
                {node.icon}
              </span>
            )}
            <span title={node.label} className="truncate group-aria-disabled/row:opacity-50">
              {node.label}
            </span>
          </div>
        );
      })}
    </div>
  );
}
