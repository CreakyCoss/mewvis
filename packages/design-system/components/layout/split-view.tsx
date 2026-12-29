import { useLayoutEffect, useRef, type ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

type SplitViewProps = {
  master: ReactNode;
  children: ReactNode;
  activePane: "master" | "detail";
  onBack: () => void;
  backLabel?: string;
  className?: string;
  detailScroll?: "pane" | "child";
};

/** Both panes stay mounted. Collapse against the available panel, not the window. */
export function SplitView({
  master,
  children,
  activePane,
  onBack,
  backLabel = "返回列表",
  detailScroll = "pane",
  className,
}: SplitViewProps) {
  const back = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const origin = useRef<HTMLElement | null>(null);
  const previous = useRef(activePane);
  useLayoutEffect(() => {
    if (previous.current === activePane) return;
    previous.current = activePane;
    if (activePane === "detail") {
      if (back.current?.getClientRects().length) back.current.focus({ preventScroll: true });
    } else {
      // A confirmation can still own the focus trap in this commit.
      const frame = requestAnimationFrame(() => {
        const target = origin.current?.isConnected ? origin.current : list.current;
        target?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [activePane]);

  return (
    <div data-slot="split-view" className={cn("@container/split h-full min-h-0 min-w-0", className)}>
      <div className="flex h-full min-h-0">
        <div
          ref={list}
          tabIndex={-1}
          data-slot="split-master"
          className={cn(
            "min-h-0 w-full min-w-0 overflow-auto overscroll-contain bg-surface/40 outline-none @min-[42rem]/split:block @min-[42rem]/split:w-[clamp(15rem,33%,22rem)] @min-[42rem]/split:shrink-0 @min-[42rem]/split:border-r",
            activePane === "detail" && "hidden",
          )}
          onFocusCapture={(event) => {
            origin.current = event.target;
          }}
          onClickCapture={(event) => {
            if (event.target instanceof Element) {
              origin.current = event.target.closest<HTMLElement>("button,a,[tabindex]") ?? origin.current;
            }
          }}
        >
          {master}
        </div>
        <div
          data-slot="split-detail"
          className={cn(
            "min-h-0 min-w-0 flex-1 flex-col @min-[42rem]/split:flex",
            activePane === "detail" ? "flex" : "hidden",
          )}
        >
          <Button
            ref={back}
            variant="ghost"
            type="button"
            size="sm"
            className="m-2 self-start text-muted-foreground @min-[42rem]/split:hidden"
            onClick={onBack}
          >
            <ArrowLeft aria-hidden />
            {backLabel}
          </Button>
          <div
            data-slot="split-content"
            className={cn(
              "min-h-0 min-w-0 flex-1",
              detailScroll === "pane" ? "overflow-auto overscroll-contain" : "overflow-hidden",
            )}
          >
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
