import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

export type PaneProps = ComponentProps<"div"> & {
  /** The parent arranges siblings. Only this region owns its inset and optional scroll area. */
  inset?: boolean;
  scroll?: boolean;
};

export function Pane({ inset = true, scroll = false, className, ...props }: PaneProps) {
  return (
    <div
      data-slot="pane"
      data-inset={inset || undefined}
      className={cn(
        "min-h-0 min-w-0",
        inset && "px-inset py-group",
        scroll && "overflow-auto overscroll-contain",
        className,
      )}
      {...props}
    />
  );
}
