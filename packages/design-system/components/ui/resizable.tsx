"use client";

import { GripVertical } from "lucide-react";
import * as ResizablePrimitive from "react-resizable-panels";

import { cn } from "../../lib/utils";

const resizeTargetMinimumSize = { coarse: 44, fine: 16 };

function ResizablePanelGroup({ className, ...props }: ResizablePrimitive.GroupProps) {
  return (
    <ResizablePrimitive.Group
      data-slot="resizable-panel-group"
      resizeTargetMinimumSize={resizeTargetMinimumSize}
      className={cn("flex h-full w-full aria-[orientation=vertical]:flex-col", className)}
      {...props}
    />
  );
}

function ResizablePanel({ ...props }: ResizablePrimitive.PanelProps) {
  return <ResizablePrimitive.Panel data-slot="resizable-panel" {...props} />;
}

function ResizableHandle({
  withHandle,
  className,
  ...props
}: ResizablePrimitive.SeparatorProps & {
  withHandle?: boolean;
}) {
  return (
    <ResizablePrimitive.Separator
      data-slot="resizable-handle"
      className={cn(
        "group/resizer data-[separator=hover]:bg-primary data-[separator=active]:bg-primary",
        "relative z-10 flex w-px items-center justify-center bg-border ring-offset-background focus-visible:ring-1 focus-visible:ring-ring focus-visible:outline-hidden aria-[orientation=horizontal]:h-px aria-[orientation=horizontal]:w-full [&[aria-orientation=horizontal]>div]:rotate-90",
        // Keep the entire touch hit area on the separator so the browser
        // doesn't start panning and cancel a drag near the panel edge.
        "after:absolute after:inset-y-0 after:left-1/2 after:w-4 after:-translate-x-1/2 pointer-coarse:after:w-[44px]",
        "aria-[orientation=horizontal]:after:left-0 aria-[orientation=horizontal]:after:h-4 aria-[orientation=horizontal]:after:w-full aria-[orientation=horizontal]:after:translate-x-0 aria-[orientation=horizontal]:after:-translate-y-1/2 pointer-coarse:aria-[orientation=horizontal]:after:h-[44px] pointer-coarse:aria-[orientation=horizontal]:after:w-full",
        className,
      )}
      {...props}
    >
      {withHandle && (
        <div
          aria-hidden
          className="pointer-events-none z-10 flex h-8 w-3 shrink-0 items-center justify-center rounded-full border bg-card text-muted-foreground group-focus-visible/resizer:border-primary group-data-[separator=hover]/resizer:border-primary group-data-[separator=active]/resizer:border-primary group-data-[separator=active]/resizer:text-primary"
        >
          <GripVertical className="size-3 shrink-0" />
        </div>
      )}
    </ResizablePrimitive.Separator>
  );
}

export { ResizableHandle, ResizablePanel, ResizablePanelGroup };
