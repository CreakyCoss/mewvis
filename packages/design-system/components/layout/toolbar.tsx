import { Ellipsis } from "lucide-react";
import { Toolbar as ToolbarPrimitive } from "radix-ui";
import { cn } from "../../lib/utils";
import { ActionMenu, type Action } from "../action-menu";
import { Button } from "../ui/button";

type ToolbarProps = {
  label: string;
  actions: readonly (Action & { pressed?: boolean })[];
  more?: readonly Action[];
  className?: string;
};

/** One Tab stop. Arrow keys navigate primary tools. Secondary actions share a menu. */
export function Toolbar({ label, actions, more, className }: ToolbarProps) {
  return (
    <ToolbarPrimitive.Root
      data-slot="toolbar"
      aria-label={label}
      className={cn("@container/tools flex min-w-0 flex-wrap items-center gap-1", className)}
    >
      {actions.map(({ id, label: name, icon, onSelect, disabled, pressed, destructive }) => (
        <ToolbarPrimitive.Button key={id} asChild disabled={!!disabled}>
          <Button
            type="button"
            variant={destructive ? "destructive" : pressed ? "secondary" : "ghost"}
            size="sm"
            onClick={onSelect}
            aria-label={name}
            aria-pressed={pressed}
            title={name}
            className="max-w-full"
          >
            {icon && <span aria-hidden>{icon}</span>}
            <span className={cn("truncate", !!icon && "@max-[22rem]/tools:sr-only")}>{name}</span>
          </Button>
        </ToolbarPrimitive.Button>
      ))}
      {!!more?.length && (
        <ActionMenu
          label={label + "的更多操作"}
          actions={more}
          trigger={
            <ToolbarPrimitive.Button asChild>
              <Button type="button" variant="ghost" size="icon-sm" className="ms-auto">
                <Ellipsis aria-hidden />
              </Button>
            </ToolbarPrimitive.Button>
          }
        />
      )}
    </ToolbarPrimitive.Root>
  );
}
