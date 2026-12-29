import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDown } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "./button";

type MessageScrollerProps = {
  children: ReactNode;
  label?: string;
  className?: string;
  contentClassName?: string;
};

/** Keep a keyed first row in place when older history is prepended.
 * The viewport follows a growing reply only while the reader is at the bottom. */
export function MessageScroller({ label = "消息记录", children, className, contentClassName }: MessageScrollerProps) {
  const viewport = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const anchor = useRef<Element | null>(null);
  const follow = useRef(true);
  const [away, setAway] = useState(false);

  function updatePosition() {
    const box = viewport.current!;
    follow.current = box.scrollHeight - box.scrollTop - box.clientHeight <= 24;
    setAway(!follow.current);
  }

  function jump() {
    const box = viewport.current!;
    box.scrollTop = box.scrollHeight;
    updatePosition();
  }

  useLayoutEffect(() => {
    const list = content.current!;
    const box = viewport.current!;
    const previous = anchor.current;
    const first = list.firstElementChild;
    if (previous && first && previous !== first && previous.parentNode === list) {
      box.scrollTop += previous.getBoundingClientRect().top - first.getBoundingClientRect().top;
      updatePosition();
    } else if (follow.current) {
      jump();
    }
    anchor.current = first;
  }, [children]);

  useLayoutEffect(() => {
    const box = viewport.current!;
    const observer = new ResizeObserver(() => {
      if (!box.clientHeight) return;
      if (follow.current) jump();
      else updatePosition();
    });
    observer.observe(box);
    observer.observe(content.current!);
    return () => observer.disconnect();
  }, []);

  return (
    <div data-slot="message-scroller" className={cn("relative h-full min-h-0 min-w-0", className)}>
      <div
        ref={viewport}
        data-slot="message-viewport"
        role="log"
        aria-label={label}
        tabIndex={0}
        onScroll={updatePosition}
        className="app-control-focus h-full overflow-auto overscroll-contain rounded-control [overflow-anchor:none]"
      >
        <div ref={content} className={cn("grid min-w-0 grid-cols-1 gap-group", contentClassName)}>
          {children}
        </div>
      </div>
      {away && (
        <Button
          type="button"
          size="icon-sm"
          variant="outline"
          aria-label="回到最新消息"
          className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-card shadow-md"
          onClick={() => {
            jump();
            viewport.current?.focus({ preventScroll: true });
          }}
        >
          <ArrowDown aria-hidden />
        </Button>
      )}
    </div>
  );
}
