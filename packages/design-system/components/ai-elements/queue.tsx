import { ArrowDown, ArrowUp, X } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

export type QueueProps = {
  label: string;
  items: readonly { id: string; title: string }[];
  onMove?: (id: string, toIndex: number) => void;
  onRemove?: (id: string) => void;
  className?: string;
};

/** The caller owns the order. Reordering uses zero-based destination positions. */
export function Queue({ label, items, onMove, onRemove, className }: QueueProps) {
  return (
    <ol data-slot="queue" aria-label={label} className={cn("w-full min-w-0 divide-y", className)}>
      {items.map(({ id, title }, index) => (
        <li key={id} className="flex min-w-0 flex-wrap items-center gap-1 py-1 text-label">
          <span className="me-1 text-caption text-muted-foreground tabular-nums">{index + 1}</span>
          <span className="min-w-0 flex-1 basis-20 wrap-anywhere">{title}</span>
          <div className="ms-auto flex shrink-0">
            {onMove && (
              <>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={"上移" + title}
                  disabled={index === 0}
                  onClick={() => onMove(id, index - 1)}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  aria-label={"下移" + title}
                  disabled={index === items.length - 1}
                  onClick={() => onMove(id, index + 1)}
                >
                  <ArrowDown aria-hidden />
                </Button>
              </>
            )}
            {onRemove && (
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={"移除" + title}
                onClick={() => onRemove(id)}
              >
                <X aria-hidden />
              </Button>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}
