import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "../../lib/utils";

type SectionProps = Omit<ComponentProps<"section">, "title"> & {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  variant?: "plain" | "panel";
  heading?: "h2" | "h3" | "h4";
};

export function Section({
  title,
  description,
  actions,
  variant = "plain",
  heading: Heading = "h3",
  children,
  className,
  ...props
}: SectionProps) {
  const id = useId();
  return (
    <section
      data-slot="section"
      aria-labelledby={id}
      data-variant={variant}
      className={cn(
        "grid min-w-0 grid-cols-1 gap-group",
        variant === "panel" && "rounded-panel border bg-card p-inset",
        className,
      )}
      {...props}
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <div className="grid min-w-0 max-w-full grid-cols-1 gap-1 wrap-anywhere">
          <Heading id={id} className="min-w-0 text-body font-semibold">
            {title}
          </Heading>
          {description && <div className="text-label text-muted-foreground">{description}</div>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}
