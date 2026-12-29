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

export type FlexProps = ComponentProps<"div"> & {
  direction?: "row" | "column";
  gap?: keyof typeof gaps;
  align?: keyof typeof alignments;
  justify?: keyof typeof positions;
  wrap?: boolean;
  inline?: boolean;
};

/** A flex context with no spacing or wrapping imposed on its children. */
export function Flex({
  direction = "row",
  gap = "none",
  align = "stretch",
  justify = "start",
  wrap = false,
  inline = false,
  className,
  ...props
}: FlexProps) {
  return (
    <div
      data-slot="flex"
      className={cn(
        "min-w-0",
        inline ? "inline-flex" : "flex",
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
