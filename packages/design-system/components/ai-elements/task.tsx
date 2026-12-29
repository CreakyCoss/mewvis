import type { ReactNode } from "react";
import { TraceIndicator, type TraceStatus } from "../ui/trace";
import { cn } from "../../lib/utils";

export type TaskProps = {
  title: string;
  status: TraceStatus;
  children?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export function Task({ title, status, actions, children, className }: TaskProps) {
  return (
    <div data-slot="task" className={cn("flex min-w-0 items-start gap-2 py-1.5 text-label", className)}>
      <span className="mt-0.5 inline-flex">
        <TraceIndicator status={status} />
      </span>
      <div className="grid min-w-0 flex-1 grid-cols-1 gap-1 wrap-anywhere">
        <span className={status === "failed" ? "text-destructive" : ""}>{title}</span>
        {children && <div className="text-caption text-muted-foreground">{children}</div>}
      </div>
      {actions && <div className="flex max-w-1/2 flex-wrap justify-end gap-1">{actions}</div>}
    </div>
  );
}
