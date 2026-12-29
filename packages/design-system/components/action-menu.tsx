import { Fragment, type ReactElement, type ReactNode } from "react";
import { Ellipsis } from "lucide-react";
import { Button } from "./ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./ui/dropdown-menu";

export type Action = {
  id: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
  disabled?: boolean;
  destructive?: boolean;
};

type ActionMenuProps = {
  label: string;
  actions: readonly Action[];
  trigger?: ReactElement;
  align?: "start" | "end";
};

/** An action list for a row, card, or toolbar. Separate destructive items from the preceding group. */
export function ActionMenu({ label, actions, trigger, align = "end" }: ActionMenuProps) {
  if (!actions.length) return null;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild aria-label={label}>
        {trigger ?? (
          <Button type="button" variant="ghost" size="icon-sm">
            <Ellipsis aria-hidden />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} aria-label={label} className="w-auto min-w-36">
        {actions.map(({ id, label: text, icon, onSelect, disabled, destructive }, index) => (
          <Fragment key={id}>
            {index > 0 && destructive && !actions[index - 1]?.destructive && <DropdownMenuSeparator />}
            <DropdownMenuItem
              disabled={!!disabled}
              variant={destructive ? "destructive" : "default"}
              onSelect={onSelect}
              className="cursor-pointer wrap-anywhere pointer-coarse:min-h-(--touch-target)"
            >
              {icon && (
                <span aria-hidden className="shrink-0">
                  {icon}
                </span>
              )}
              {text}
            </DropdownMenuItem>
          </Fragment>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
