import type { ComponentProps } from "react";
import { CornerDownRight } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

export function Suggestion({ children, className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={cn("h-auto min-h-8 max-w-full justify-start py-1.5 text-left whitespace-normal", className)}
      {...props}
    >
      <CornerDownRight aria-hidden className="size-icon-sm text-muted-foreground" />
      <span className="min-w-0 wrap-anywhere">{children}</span>
    </Button>
  );
}
