import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import { Progress } from "../ui/progress";

export type ContextProps = { used: number; capacity: number; children?: ReactNode; className?: string };

export function Context({ used, capacity, children, className }: ContextProps) {
  const valid = Number.isFinite(used) && used >= 0 && Number.isFinite(capacity) && capacity > 0;
  const ratio = valid ? Math.round((100 * used) / capacity) : 0;
  const value = Math.min(100, ratio);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className={cn("max-w-full text-muted-foreground tabular-nums", className)}
        >
          <svg
            viewBox="0 0 20 20"
            className={cn("size-icon -rotate-90", ratio >= 90 ? "text-warning" : "text-primary")}
            aria-hidden
          >
            <circle cx="10" cy="10" r="8" strokeWidth="3" className="stroke-border" fill="none" />
            <circle
              cx="10"
              cy="10"
              r="8"
              pathLength="100"
              strokeDasharray={value + " 100"}
              strokeWidth="3"
              stroke="currentColor"
              fill="none"
            />
          </svg>
          上下文 {valid ? ratio + "%" : "未知"}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label="上下文用量" className="max-w-[calc(100vw-1.5rem)] gap-3 text-label">
        <strong className="font-medium">上下文用量</strong>
        {valid ? (
          <>
            <Progress value={value} aria-label="上下文使用比例" />
            <div className="text-caption text-muted-foreground tabular-nums wrap-anywhere">
              {used.toLocaleString("zh-CN")} / {capacity.toLocaleString("zh-CN")} tokens
            </div>
          </>
        ) : (
          <span className="text-muted-foreground">暂无用量数据</span>
        )}
        {children}
      </PopoverContent>
    </Popover>
  );
}
