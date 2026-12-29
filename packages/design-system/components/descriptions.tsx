import type { ComponentProps, ReactNode } from "react";
import { cn } from "../lib/utils";

type DescriptionsProps = ComponentProps<"dl"> & {
  items: readonly { label: string; value: ReactNode; full?: boolean }[];
  layout?: "columns" | "rows";
};

/** Wrap metadata into columns, or keep terms aligned in a compact inspector. */
export function Descriptions({ items, layout = "columns", className, ...props }: DescriptionsProps) {
  return (
    <dl
      data-slot="descriptions"
      className={cn(
        "@container/info grid min-w-0 gap-group text-label wrap-anywhere",
        layout === "columns" && "grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))]",
        className,
      )}
      {...props}
    >
      {items.map(({ label, value, full }) => (
        <div
          key={label}
          className={cn(
            "grid min-w-0 grid-cols-1 content-start gap-1",
            full && "col-span-full",
            layout === "rows" && "@min-[16rem]/info:grid-cols-[minmax(5rem,30%)_1fr] @min-[16rem]/info:gap-3",
          )}
        >
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="min-w-0">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
