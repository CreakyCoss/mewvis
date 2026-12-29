import { Children, type ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Trace, type TraceProps } from "../ui/trace";

/** Ordered, user-visible activity. Each child supplies the content of one step. */
export function ChainOfThought({
  title = "执行步骤",
  children,
  ...props
}: Omit<TraceProps, "title" | "meta" | "children"> & { title?: string; children: ReactNode }) {
  const steps = Children.toArray(children);
  return (
    <Trace {...props} title={title} meta={steps.length + " 步"}>
      <ol className="min-w-0 py-1">
        {Children.map(steps, (child, i) => (
          <li
            className={cn(
              "relative ms-2 min-w-0 ps-4",
              i < steps.length - 1 &&
                "pb-3 before:absolute before:inset-s-0 before:top-2 before:h-full before:border-s",
            )}
          >
            <span
              aria-hidden
              className="absolute inset-s-0 top-2 size-1.5 -translate-x-1/2 rounded-full bg-muted-foreground rtl:translate-x-1/2"
            />
            {child}
          </li>
        ))}
      </ol>
    </Trace>
  );
}
