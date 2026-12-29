import type { ReactNode } from "react";
import { cn } from "../lib/utils";
import { Spinner } from "./ui/spinner";

type LoadingOverlayProps = {
  loading: boolean;
  label?: string;
  children: ReactNode;
  className?: string;
};

/** Block only the busy region. Its draft values and scroll position survive the request. */
export function LoadingOverlay({ loading, label = "正在加载", children, className }: LoadingOverlayProps) {
  return (
    <div data-slot="loading-overlay" className={cn("relative isolate min-w-0", className)}>
      <div aria-busy={loading} inert={loading} className="min-w-0">
        {children}
      </div>
      {loading && (
        <div className="absolute inset-0 z-10 grid cursor-wait place-items-center rounded-[inherit] bg-background/75">
          <div
            role="status"
            className="flex max-w-full items-center gap-2 rounded-control border bg-card px-3 py-2 text-label shadow-xs"
          >
            <Spinner aria-hidden className="shrink-0 text-primary" />
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </div>
        </div>
      )}
    </div>
  );
}
