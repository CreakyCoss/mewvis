import { SquareTerminal } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { MessageScroller } from "../ui/message-scroller";

type TerminalProps = { command: string; output: string; actions?: ReactNode; className?: string };

/** Read-only plain text. The component never executes the displayed command. */
export function Terminal({ command, output, actions, className }: TerminalProps) {
  return (
    <div
      data-slot="terminal"
      className={cn(
        "flex h-44 min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-control border bg-surface",
        className,
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2 border-b px-3 py-2">
        <SquareTerminal aria-hidden className="size-icon shrink-0 text-muted-foreground" />
        <code className="min-w-0 flex-1 text-caption wrap-anywhere">{command}</code>
        {actions}
      </div>
      <MessageScroller label="终端输出" className="h-auto flex-1" contentClassName="p-3">
        <pre className="min-w-0 text-caption leading-relaxed whitespace-pre-wrap wrap-anywhere">{output}</pre>
      </MessageScroller>
    </div>
  );
}
