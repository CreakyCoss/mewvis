import { Bookmark, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

type CheckpointProps = {
  title: string;
  meta?: ReactNode;
  onRestore?: () => void;
  restoring?: boolean;
  className?: string;
};
export function Checkpoint({ title, meta, onRestore, restoring = false, className }: CheckpointProps) {
  return (
    <div data-slot="checkpoint" className={cn("flex min-w-0 flex-wrap items-center gap-2 border-y py-2", className)}>
      <Bookmark className="size-icon shrink-0 text-muted-foreground" aria-hidden />
      <div className="grid min-w-0 flex-1 basis-24 gap-0.5 wrap-anywhere">
        <span className="text-label font-medium">{title}</span>
        {meta && <span className="text-caption text-muted-foreground">{meta}</span>}
      </div>
      {onRestore && (
        <Button type="button" size="sm" variant="ghost" className="ms-auto" loading={restoring} onClick={onRestore}>
          <RotateCcw aria-hidden />
          恢复
        </Button>
      )}
    </div>
  );
}
