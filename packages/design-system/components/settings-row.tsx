import { useId, type ReactNode } from "react";
import { cn } from "../lib/utils";

type SettingsRowProps = {
  title: string;
  description?: ReactNode;
  className?: string;
  /** Let large controls move below their label rather than squeezing the copy. */
  layout?: "inline" | "responsive" | "stacked";
  children: (control: { id: string; "aria-describedby"?: string }) => ReactNode;
};

/** Spread the supplied ID and description on the actual switch, trigger or input. */
export function SettingsRow({ title, description, children, className, layout = "inline" }: SettingsRowProps) {
  const id = useId();
  return (
    <div
      data-slot="settings-row"
      data-layout={layout}
      className={cn(
        "flex min-h-14 min-w-0 gap-x-group gap-y-2 py-3",
        layout === "stacked" ? "flex-col" : "items-center justify-between",
        layout === "responsive" && "flex-wrap @max-[28rem]/settings:flex-col @max-[28rem]/settings:items-stretch",
        className,
      )}
    >
      <div
        className={cn(
          "grid min-w-0 gap-1 wrap-anywhere",
          layout === "responsive" && "grow basis-36 @max-[28rem]/settings:basis-auto",
        )}
      >
        <label htmlFor={id} className="cursor-pointer text-label font-medium">
          {title}
        </label>
        {description && (
          <div id={id + "-desc"} className="text-caption text-muted-foreground">
            {description}
          </div>
        )}
      </div>
      <div
        data-slot="settings-control"
        className={cn(
          "grid min-w-0 grid-cols-1",
          layout === "inline"
            ? "min-w-(--touch-target) place-items-center"
            : layout === "responsive" && "grow basis-52 justify-items-end @max-[28rem]/settings:basis-auto",
        )}
      >
        {children(description ? { id, "aria-describedby": id + "-desc" } : { id })}
      </div>
    </div>
  );
}
