import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { MessageScroller } from "../ui/message-scroller";

type ChatProps = {
  children: ReactNode;
  label?: string;
  header?: ReactNode;
  composer?: ReactNode;
  className?: string;
};

/** A visual thread. Supply keyed message rows and any composer or read-only footer. */
export function Chat({ children, label = "对话", header, composer, className }: ChatProps) {
  return (
    <section
      data-slot="chat"
      aria-label={label}
      className={cn("flex h-full min-h-0 w-full min-w-0 flex-col gap-group", className)}
    >
      {header && <div className="min-w-0 shrink-0">{header}</div>}
      <MessageScroller className="h-auto flex-1" contentClassName="px-1 py-1">
        {children}
      </MessageScroller>
      {composer && <div className="min-w-0 shrink-0">{composer}</div>}
    </section>
  );
}
