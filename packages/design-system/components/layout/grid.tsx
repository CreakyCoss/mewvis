import type { ComponentProps } from "react";
import { cn } from "../../lib/utils";

type GridProps = ComponentProps<"div"> & {
  /** A CSS length. Each item shrinks to fit even in a narrower sidebar. */
  minColumnWidth?: string;
  /** Cap the number of columns without forcing that many on narrow screens. */
  columns?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Set to false to preserve empty tracks when filtering a gallery. */
  stretch?: boolean;
  gap?: "none" | "sm" | "group" | "inset";
};

const gaps = { none: "0px", sm: "0.5rem", group: "var(--space-group)", inset: "var(--space-inset)" };

export function Grid({
  minColumnWidth = "16rem",
  columns,
  stretch = true,
  gap = "group",
  className,
  style,
  ...props
}: GridProps) {
  const spacing = gaps[gap];
  const min = columns
    ? `max(${minColumnWidth}, calc((100% - ${columns - 1} * ${spacing}) / ${columns}))`
    : minColumnWidth;
  return (
    <div
      data-slot="grid"
      className={cn("grid min-w-0 *:min-w-0", className)}
      style={{
        gap: spacing,
        gridTemplateColumns: `repeat(${stretch ? "auto-fit" : "auto-fill"}, minmax(min(100%, ${min}), 1fr))`,
        ...style,
      }}
      {...props}
    />
  );
}
