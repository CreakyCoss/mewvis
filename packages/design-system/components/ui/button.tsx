import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";

import { cn } from "../../lib/utils";
import { Spinner } from "./spinner";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-control border border-transparent bg-clip-padding text-label font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow,opacity,transform] duration-(--motion-fast) ease-(--ease-standard) app-control-focus app-touch-target select-none active:not-aria-[haspopup]:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-45 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-icon",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[var(--shadow-primary)] hover:bg-primary-hover active:bg-primary-pressed hover:shadow-[0_6px_18px_-12px_color-mix(in_oklab,var(--primary)_68%,transparent)] active:shadow-xs",
        outline:
          "border-border bg-card/85 shadow-xs hover:border-primary/28 hover:bg-accent/60 hover:text-accent-foreground active:bg-accent/85 aria-expanded:border-primary/20 aria-expanded:bg-accent aria-expanded:text-accent-foreground dark:border-input dark:bg-input/25 dark:hover:bg-input/45",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/78 active:bg-secondary/90 aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-accent/65 hover:text-accent-foreground active:bg-accent/90 aria-expanded:bg-accent aria-expanded:text-accent-foreground dark:hover:bg-muted/70",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20 focus-visible:outline-destructive dark:bg-destructive/20 dark:hover:bg-destructive/30",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-control gap-1.5 px-2.5 in-data-[slot=button-group]:rounded-control has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 rounded-[min(var(--radius-control),8px)] px-2 text-xs in-data-[slot=button-group]:rounded-control has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-8 gap-1 rounded-[min(var(--radius-control),10px)] px-2.5 in-data-[slot=button-group]:rounded-control has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
        lg: "h-10 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-9",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-control),8px)] in-data-[slot=button-group]:rounded-control [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 rounded-[min(var(--radius-control),10px)] in-data-[slot=button-group]:rounded-control",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> &
  (
    | { asChild?: false; loading?: boolean; loadingText?: string }
    | { asChild?: boolean; loading?: never; loadingText?: never }
  );

function Button(props: ButtonProps) {
  const { className, variant = "default", size = "default", asChild, loading, loadingText, children, ...rest } = props;
  const Comp = asChild ? Slot.Root : "button";
  const busy = loading ? { disabled: true, "aria-busy": true } : undefined;
  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size }), loading && "aria-busy:opacity-80", className)}
      {...rest}
      {...busy}
    >
      {asChild || (loading === undefined && loadingText === undefined) ? children : buttonContent(props)}
    </Comp>
  );
}

function buttonContent({ children, size, loading, loadingText }: ButtonProps) {
  const smallIcon = size === "xs" || size === "icon-xs";
  const spinner = (
    <Spinner aria-hidden className={cn(smallIcon ? "size-3" : "size-icon", !loading && "animate-none")} />
  );

  if (size?.startsWith("icon")) {
    // Keep a visually hidden label available even when the glyph is replaced.
    return (
      <>
        {loading && spinner}
        <span className={loading ? "sr-only [&>svg]:hidden" : "contents"}>{children}</span>
      </>
    );
  }

  if (loadingText === undefined) {
    // A text-only label reserves half the icon and gap on either side while idle.
    const reserve =
      size === "xs" ? "px-2" : size === "sm" ? "px-2.5" : "px-[calc((var(--icon-size)+--spacing(1.5))/2)]";
    return (
      <>
        {loading && spinner}
        <span
          className={cn(
            "inline-flex items-center gap-[inherit]",
            loading ? "[&>svg]:hidden" : [reserve, "has-[>svg]:px-0"],
          )}
        >
          {children}
        </span>
      </>
    );
  }

  // Both labels size the same grid cell so adjacent actions stay in place.
  const cell = "col-start-1 row-start-1 inline-flex items-center justify-center gap-[inherit]";
  return (
    <span className="inline-grid gap-[inherit]">
      <span aria-hidden={loading} className={cn(cell, loading && "invisible")}>
        {children}
      </span>
      <span aria-hidden={!loading} className={cn(cell, !loading && "invisible")}>
        {spinner}
        {loadingText}
      </span>
    </span>
  );
}

export { Button, buttonVariants };
