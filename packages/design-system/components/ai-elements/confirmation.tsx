import { useId, type ReactNode } from "react";
import { CircleCheck, CircleX, ShieldQuestion } from "lucide-react";
import { Button } from "../ui/button";
import { Spinner } from "../ui/spinner";
import { cn } from "../../lib/utils";

export type ConfirmationProps = {
  title: string;
  children?: ReactNode;
  acceptLabel?: string;
  rejectLabel?: string;
  className?: string;
} & (
  | { status?: "pending"; onDecision: (accepted: boolean) => void }
  | { status: "submitting" | "accepted" | "rejected"; onDecision?: (accepted: boolean) => void }
);

/** Reflect a decision from the caller. Clicking never grants a capability by itself. */
export function Confirmation({
  title,
  status = "pending",
  children,
  onDecision,
  acceptLabel = "允许",
  rejectLabel = "拒绝",
  className,
}: ConfirmationProps) {
  const id = useId();
  const done = status === "accepted" || status === "rejected";
  const waiting = status === "submitting";
  const Icon = done ? (status === "accepted" ? CircleCheck : CircleX) : ShieldQuestion;
  return (
    <section
      data-slot="confirmation"
      aria-labelledby={id}
      className={cn("grid w-full min-w-0 grid-cols-1 gap-2 rounded-panel border bg-card p-3 text-label", className)}
    >
      <div className="flex items-center gap-2 font-medium">
        <Icon className="size-icon shrink-0 text-primary" aria-hidden />
        <span id={id} className="min-w-0 wrap-anywhere">
          {title}
        </span>
      </div>
      {children && <div className="min-w-0 text-muted-foreground wrap-anywhere">{children}</div>}
      {done || waiting ? (
        <span role="status" className="flex items-center gap-1.5 text-caption text-muted-foreground">
          {waiting && <Spinner aria-hidden />}
          {waiting ? "正在提交选择…" : status === "accepted" ? "已允许" : "已拒绝"}
        </span>
      ) : (
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" size="sm" variant="outline" onClick={() => onDecision?.(false)}>
            {rejectLabel}
          </Button>
          <Button type="button" size="sm" onClick={() => onDecision?.(true)}>
            {acceptLabel}
          </Button>
        </div>
      )}
    </section>
  );
}
