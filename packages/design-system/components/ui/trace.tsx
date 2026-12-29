import { useId, useState, type ReactNode } from "react";
import { CheckCircle2, ChevronDown, Circle, CircleAlert, LoaderCircle } from "lucide-react";
import { cn } from "../../lib/utils";

const states = {
  pending: { title: "等待中", icon: Circle, style: "text-muted-foreground" },
  running: { title: "进行中", icon: LoaderCircle, style: "text-primary animate-spin motion-reduce:animate-none" },
  completed: { title: "已完成", icon: CheckCircle2, style: "text-success" },
  failed: { title: "失败", icon: CircleAlert, style: "text-destructive" },
};
export type TraceStatus = keyof typeof states;

export function TraceIndicator({ status }: { status: TraceStatus }) {
  const { title, icon: Icon, style } = states[status];
  return (
    <span className="inline-flex shrink-0 items-center" title={title}>
      <Icon aria-hidden className={cn("size-icon", style)} />
      <span className="sr-only">{title}</span>
    </span>
  );
}

export type TraceProps = {
  title: ReactNode;
  status: TraceStatus;
  children?: ReactNode;
  meta?: ReactNode;
  className?: string;
  defaultOpen?: boolean;
};

/** Auto-expand active and failed steps until the reader makes an explicit choice. */
export function Trace({ title, status, children, meta, className, defaultOpen }: TraceProps) {
  const id = useId();
  const [choice, setChoice] = useState(defaultOpen);
  const open = choice ?? (status === "running" || status === "failed");
  const heading = (
    <>
      <TraceIndicator status={status} />
      <span className="min-w-0 flex-1 wrap-anywhere">{title}</span>
      {meta != null && (
        <span className="max-w-1/2 min-w-0 text-caption text-muted-foreground wrap-anywhere">{meta}</span>
      )}
    </>
  );
  const row = "flex w-full min-w-0 items-center gap-2 px-3 py-2 text-left text-label font-medium";
  const hasDetails = children != null && children !== false;
  return (
    <div
      data-slot="trace"
      data-status={status}
      className={cn("app-process-block w-full min-w-0 overflow-hidden rounded-control", className)}
    >
      {hasDetails ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          className={cn(
            row,
            "app-process-trigger app-touch-target app-control-focus cursor-pointer focus-visible:-outline-offset-2",
          )}
          onClick={() => setChoice(!open)}
        >
          {heading}
          <ChevronDown
            className={cn(
              "size-icon-sm shrink-0 transition-transform motion-reduce:transition-none",
              open && "rotate-180",
            )}
            aria-hidden
          />
        </button>
      ) : (
        <div className={row}>{heading}</div>
      )}
      {hasDetails && (
        <div id={id} hidden={!open} className="app-process-content min-w-0 px-3 py-2 text-label wrap-anywhere">
          {children}
        </div>
      )}
    </div>
  );
}
