import { useId, useState } from "react";
import { ArrowUpRight, ChevronDown, Library } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

export type Source = { id: string; title: string; description?: string };
type SourcesProps = {
  items: readonly Source[];
  onOpen?: (id: string) => void;
  defaultOpen?: boolean;
  className?: string;
};

export function Sources({ items, onOpen, defaultOpen = false, className }: SourcesProps) {
  const id = useId();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div data-slot="sources" className={cn("min-w-0", className)}>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <Library aria-hidden />
        {items.length} 条来源
        <ChevronDown className={cn("size-icon-sm", open && "rotate-180")} aria-hidden />
      </Button>
      <ol id={id} hidden={!open} className="min-w-0 divide-y">
        {items.map((item, index) => {
          const body = (
            <>
              <span className="text-caption text-muted-foreground tabular-nums">{index + 1}</span>
              <span className="grid min-w-0 flex-1 grid-cols-1 gap-0.5 wrap-anywhere">
                <span>{item.title}</span>
                {item.description && <span className="text-caption text-muted-foreground">{item.description}</span>}
              </span>
            </>
          );
          const row = "flex w-full min-w-0 items-center gap-2 px-2 py-2 text-left text-label";
          return (
            <li key={item.id}>
              {onOpen ? (
                <button
                  type="button"
                  onClick={() => onOpen(item.id)}
                  className={cn(
                    row,
                    "app-control-focus app-touch-target cursor-pointer rounded-control hover:bg-muted",
                  )}
                >
                  {body}
                  <ArrowUpRight aria-hidden className="size-icon-sm shrink-0 text-muted-foreground" />
                </button>
              ) : (
                <div className={row}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
