import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Stack } from "./stack";

type StatusBarProps = ComponentProps<"div"> & {
  actions?: ReactNode;
};

/** Keep the live message separate from the interactive controls. */
export function StatusBar({ actions, children, className, ...props }: StatusBarProps) {
  return (
    <Stack
      direction="row"
      justify="between"
      data-slot="status-bar"
      className={cn("min-h-14 shrink-0 gap-y-1 bg-card px-inset py-2 text-caption", className)}
      {...props}
    >
      {children != null && (
        <div
          role="status"
          aria-atomic="true"
          className="flex min-w-0 flex-wrap items-center gap-1 text-muted-foreground wrap-anywhere"
        >
          {children}
        </div>
      )}
      {actions && (
        <Stack direction="row" justify="end" className="ms-auto">
          {actions}
        </Stack>
      )}
    </Stack>
  );
}
