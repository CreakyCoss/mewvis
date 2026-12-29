import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

type CodeBlockProps = {
  code: string;
  language?: string;
  actions?: ReactNode;
  wrap?: boolean;
  className?: string;
};

/** Display text as supplied. Clipboard and file actions belong to the caller. */
export function CodeBlock({ code, language, actions, wrap = false, className }: CodeBlockProps) {
  return (
    <div data-slot="code-block" className={cn("min-w-0 overflow-hidden rounded-control border bg-surface", className)}>
      {(language || actions) && (
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-1 border-b px-3 py-1 text-caption text-muted-foreground">
          <span className="min-w-0 wrap-anywhere">{language}</span>
          {actions}
        </div>
      )}
      <pre
        tabIndex={0}
        aria-label={language || "代码"}
        className={cn(
          "app-control-focus max-h-72 overflow-auto overscroll-contain p-3 text-caption focus-visible:-outline-offset-2",
          wrap && "whitespace-pre-wrap wrap-anywhere",
        )}
      >
        <code>{code}</code>
      </pre>
    </div>
  );
}
