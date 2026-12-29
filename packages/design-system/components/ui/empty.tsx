import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../../lib/utils";

type EmptyProps = React.ComponentProps<"div"> &
  (
    | {
        title: string;
        description?: React.ReactNode;
        icon?: React.ReactNode;
        action?: React.ReactNode;
        role?: "status" | "alert";
        children?: never;
      }
    | { description?: never; icon?: never; action?: never }
  );

function Empty({ className, title, description, icon, action, role, children, ...props }: EmptyProps) {
  // Composed content keeps native div attributes. Only the message is a live region in the shorthand.
  const shorthand = title !== undefined && children === undefined;
  return (
    <div
      data-slot="empty"
      title={shorthand ? undefined : title}
      role={shorthand ? undefined : role}
      className={cn(
        "flex w-full min-w-0 flex-1 flex-col items-center justify-center rounded-xl text-center text-balance wrap-anywhere",
        shorthand ? "gap-group px-3 py-8" : "gap-4 border border-dashed border-border/70 bg-surface/35 p-12",
        className,
      )}
      {...props}
    >
      {shorthand ? (
        <>
          <EmptyHeader role={role ?? "status"} className="gap-1.5">
            {icon && (
              <EmptyMedia variant="icon" aria-hidden className="rounded-panel border-0 bg-muted text-muted-foreground">
                {icon}
              </EmptyMedia>
            )}
            <EmptyTitle className="text-body font-semibold">{title}</EmptyTitle>
            {description && <EmptyDescription className="text-label">{description}</EmptyDescription>}
          </EmptyHeader>
          {action}
        </>
      ) : (
        children
      )}
    </div>
  );
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-header"
      className={cn("flex w-full max-w-sm flex-col items-center gap-2", className)}
      {...props}
    />
  );
}

const emptyMediaVariants = cva(
  "mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        icon: "flex size-11 shrink-0 items-center justify-center rounded-xl border border-border/60 bg-accent text-accent-foreground [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function EmptyMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cn(emptyMediaVariants({ variant, className }))}
      {...props}
    />
  );
}

function EmptyTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-title"
      className={cn("font-heading text-lg font-medium tracking-tight", className)}
      {...props}
    />
  );
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-description"
      className={cn(
        "text-sm/relaxed text-muted-foreground [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",
        className,
      )}
      {...props}
    />
  );
}

function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-content"
      className={cn("flex w-full max-w-sm min-w-0 flex-col items-center gap-4 text-sm text-balance", className)}
      {...props}
    />
  );
}

export { Empty, EmptyHeader, EmptyTitle, EmptyDescription, EmptyContent, EmptyMedia };
