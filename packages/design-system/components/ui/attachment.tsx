import type { ReactNode } from "react";
import { FileText, X } from "lucide-react";
import { Button } from "./button";
import { cn } from "../../lib/utils";

type AttachmentProps = {
  name: string;
  description?: string;
  preview?: ReactNode;
  onOpen?: () => void;
  onRemove?: () => void;
  className?: string;
};

export function Attachment({ name, description, preview, onOpen, onRemove, className }: AttachmentProps) {
  const label = (
    <>
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-tag bg-primary-subtle text-primary"
      >
        {preview ?? <FileText className="size-icon" />}
      </span>
      <span className="grid min-w-0 gap-0.5 text-left">
        <span className="truncate text-label font-medium" title={name}>
          {name}
        </span>
        {description && <span className="truncate text-caption text-muted-foreground">{description}</span>}
      </span>
    </>
  );
  const body = "flex min-w-0 flex-1 items-center gap-2 rounded-tag p-1";
  return (
    <div
      data-slot="attachment"
      className={cn("inline-flex max-w-full min-w-0 items-center gap-1 rounded-control border bg-card p-1", className)}
    >
      {onOpen ? (
        <button
          type="button"
          aria-label={"打开" + name}
          className={cn(body, "app-touch-target app-control-focus cursor-pointer hover:bg-muted")}
          onClick={onOpen}
        >
          {label}
        </button>
      ) : (
        <div className={body}>{label}</div>
      )}
      {onRemove && (
        <Button type="button" size="icon-sm" variant="ghost" aria-label={"移除" + name} onClick={onRemove}>
          <X aria-hidden />
        </Button>
      )}
    </div>
  );
}
