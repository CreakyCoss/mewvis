import { createContext, useContext, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

type Pane = "master" | "detail";
type SplitViewProps = {
  children: ReactNode;
  activePane: Pane;
  onBack: () => void;
  backLabel?: string;
  className?: string;
  /** Short names fit a narrow index. Rich rows get a wider master pane. */
  size?: "compact" | "standard";
  master?: ReactNode;
  detailScroll?: "pane" | "child";
};

type PaneState = Pick<SplitViewProps, "activePane" | "onBack" | "backLabel" | "size" | "detailScroll"> & {
  list: RefObject<HTMLDivElement | null>;
  back: RefObject<HTMLButtonElement | null>;
  origin: RefObject<HTMLElement | null>;
};

const SplitContext = createContext<PaneState | null>(null);
function useSplit() {
  const split = useContext(SplitContext);
  if (!split) throw new Error("Master and Detail must be inside SplitView");
  return split;
}

type PaneProps = { children: ReactNode; className?: string; label?: string };

export function Master({ children, label, className }: PaneProps) {
  const { list, origin, activePane, size } = useSplit();
  return (
    <div
      ref={list}
      tabIndex={-1}
      data-slot="split-master"
      role={label ? "region" : undefined}
      aria-label={label}
      className={cn(
        "min-h-0 w-full min-w-0 overflow-auto overscroll-contain outline-none",
        size === "compact"
          ? "@min-[32rem]/split:block @min-[32rem]/split:w-[clamp(9.5rem,26%,13rem)] @min-[32rem]/split:shrink-0 @min-[32rem]/split:border-e"
          : "@min-[42rem]/split:block @min-[42rem]/split:w-[clamp(15rem,33%,22rem)] @min-[42rem]/split:shrink-0 @min-[42rem]/split:border-e",
        activePane === "detail" && "hidden",
        className,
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
      {children}
    </div>
  );
}

export function Detail({ children, label, className }: PaneProps) {
  const { activePane, back, onBack, backLabel, size, detailScroll } = useSplit();
  return (
    <div
      data-slot="split-detail"
      role={label ? "region" : undefined}
      aria-label={label}
      className={cn(
        "min-h-0 min-w-0 flex-1 flex-col",
        size === "compact" ? "@min-[32rem]/split:flex" : "@min-[42rem]/split:flex",
        activePane === "detail" ? "flex" : "hidden",
      )}
    >
      <Button
        ref={back}
        variant="ghost"
        type="button"
        size="sm"
        className={cn(
          "mb-2 self-start text-muted-foreground",
          size === "compact" ? "@min-[32rem]/split:hidden" : "@min-[42rem]/split:hidden",
        )}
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
          className,
        )}
      >
        {children}
      </div>
    </div>
  );
}

/** The panes stay mounted and retain independent scroll positions at either width. */
export function SplitView({
  master,
  children,
  activePane,
  onBack,
  backLabel = "返回列表",
  size = "standard",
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
    <SplitContext.Provider value={{ activePane, size, onBack, backLabel, detailScroll, back, list, origin }}>
      <div data-slot="split-view" className={cn("@container/split h-full min-h-0 min-w-0", className)}>
        <div className="flex h-full min-h-0">
          {master === undefined ? (
            children
          ) : (
            <>
              <Master>{master}</Master>
              <Detail>{children}</Detail>
            </>
          )}
        </div>
      </div>
    </SplitContext.Provider>
  );
}
