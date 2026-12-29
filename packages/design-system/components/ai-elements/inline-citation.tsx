import { ArrowUpRight } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "../ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "../ui/popover";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../ui/tooltip";

type InlineCitationProps = { index: number; title: string; children?: ReactNode; onOpen?: () => void };

export function InlineCitation({ index, title, children, onOpen }: InlineCitationProps) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <TooltipProvider delayDuration={350}>
        <Tooltip>
          <TooltipTrigger asChild>
            <PopoverTrigger asChild>
              <button
                type="button"
                aria-label={"引用 " + index + "，" + title}
                className="app-control-focus app-touch-target mx-0.5 inline-flex min-h-5 min-w-5 cursor-pointer items-center justify-center rounded-tag bg-primary-subtle px-1 align-middle text-caption font-medium text-accent-foreground hover:bg-accent"
              >
                {index}
              </button>
            </PopoverTrigger>
          </TooltipTrigger>
          {!open && (
            <TooltipContent className="max-w-[min(18rem,calc(100vw-1.5rem))] flex-col items-start wrap-anywhere">
              <strong>{title}</strong>
              {typeof children === "string" && <span>{children}</span>}
            </TooltipContent>
          )}
        </Tooltip>
      </TooltipProvider>
      <PopoverContent
        aria-label={"来源 " + index}
        className="max-w-[calc(100vw-1.5rem)] gap-2 text-label wrap-anywhere"
      >
        <strong className="font-medium">{title}</strong>
        {children && <div className="text-muted-foreground">{children}</div>}
        {onOpen && (
          <Button
            type="button"
            variant="link"
            size="sm"
            className="self-start px-0"
            onClick={() => {
              setOpen(false);
              onOpen();
            }}
          >
            查看原文
            <ArrowUpRight aria-hidden />
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}
