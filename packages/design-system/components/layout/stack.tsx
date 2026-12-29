import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

const gaps = { none: "gap-0", xs: "gap-1", sm: "gap-2", group: "gap-group", inset: "gap-inset" };
const alignments = {
  start: "items-start",
  center: "items-center",
  end: "items-end",
  stretch: "items-stretch",
  baseline: "items-baseline",
};
const positions = { start: "justify-start", center: "justify-center", end: "justify-end", between: "justify-between" };

type StackProps = ComponentProps<"div"> & {
  direction?: "row" | "column";
  gap?: keyof typeof gaps;
  align?: keyof typeof alignments;
  justify?: keyof typeof positions;
  wrap?: boolean;
};

/** Rows wrap actions by default. Columns keep related controls together at the current density. */
export function Stack({
  direction = "column",
  gap = direction === "row" ? "sm" : "group",
  align = direction === "row" ? "center" : "stretch",
  justify = "start",
  wrap = direction === "row",
  className,
  ...props
}: StackProps) {
  return (
    <div
      data-slot="stack"
      className={cn(
        "flex min-w-0",
        direction === "column" && "flex-col",
        wrap && "flex-wrap",
        gaps[gap],
        alignments[align],
        positions[justify],
        className,
      )}
      {...props}
    />
  );
}
