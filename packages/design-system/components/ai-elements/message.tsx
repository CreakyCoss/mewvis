import type { ComponentProps, ReactNode } from "react";
import { cn } from "../../lib/utils";

export function Bubble({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="bubble"
      className={cn("min-w-0 max-w-full rounded-panel px-3 py-2 text-label leading-relaxed wrap-anywhere", className)}
      {...props}
    />
  );
}

type MessageProps = {
  from: "user" | "assistant";
  children: ReactNode;
  author?: string;
  avatar?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
};

export function Message({ from, author, avatar, meta, actions, children, className }: MessageProps) {
  const user = from === "user";
  return (
    <article
      aria-label={(author ?? (user ? "你" : "助手")) + "的消息"}
      data-slot="message"
      data-from={from}
      className={cn("flex min-w-0 items-start gap-2", user && "flex-row-reverse", className)}
    >
      {avatar && <div className="shrink-0">{avatar}</div>}
      <div className={cn("flex min-w-0 flex-col gap-1", user ? "max-w-[88%] items-end" : "items-start")}>
        {(author || meta) && (
          <div className="flex max-w-full flex-wrap items-center gap-x-2 text-caption text-muted-foreground wrap-anywhere">
            {author && <span className="font-medium">{author}</span>}
            {meta}
          </div>
        )}
        <Bubble
          className={cn(
            user ? "bg-primary text-primary-foreground" : "app-message-surface",
            typeof children === "string" && "whitespace-pre-wrap",
          )}
        >
          {children}
        </Bubble>
        {actions && <div className="flex max-w-full flex-wrap items-center gap-1 text-muted-foreground">{actions}</div>}
      </div>
    </article>
  );
}
