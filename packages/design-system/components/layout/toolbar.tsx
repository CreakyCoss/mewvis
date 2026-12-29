import { Ellipsis } from "lucide-react";
import type { ReactNode } from "react";
import { Toolbar as ToolbarPrimitive } from "radix-ui";
import { cn } from "../../lib/utils";
import { ActionMenu, type Action } from "../action-menu";
import { Button } from "../ui/button";

type ToolbarProps = {
  label: string;
  className?: string;
} & (
  | { actions: readonly (Action & { pressed?: boolean })[]; more?: readonly Action[]; children?: never; end?: never }
  | { children: ReactNode; end?: ReactNode; actions?: never; more?: never }
);

/** Mixed controls keep native keyboard handling. Command-only toolbars use roving focus. */
export function Toolbar({ label, actions, more, children, end, className }: ToolbarProps) {
  if (!actions) {
    return (
      <div
        role="group"
        data-slot="toolbar"
        aria-label={label}
        className={cn("flex min-w-0 flex-wrap items-center justify-between gap-x-group gap-y-2", className)}
      >
        {children}
        {end && (
          <div data-slot="toolbar-end" className="ms-auto min-w-0 max-w-full">
            {end}
          </div>
        )}
      </div>
    );
  }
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
