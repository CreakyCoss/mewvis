import type { ReactNode } from "react";
import { Wrench } from "lucide-react";
import { Trace, type TraceProps } from "../ui/trace";

type ToolProps = Omit<TraceProps, "title"> & { name: string; input?: ReactNode; output?: ReactNode };

export function Tool({ name, input, output, children, ...props }: ToolProps) {
  return (
    <Trace
      {...props}
      title={
        <span className="flex min-w-0 items-center gap-2">
          <Wrench className="size-icon-sm shrink-0 text-muted-foreground" aria-hidden />
          {name}
        </span>
      }
    >
      {(input != null || output != null || children != null) && (
        <div className="grid min-w-0 grid-cols-1 gap-3">
          {input != null && (
            <div className="grid min-w-0 grid-cols-1 gap-1">
              <span className="text-caption text-muted-foreground">输入</span>
              {input}
            </div>
          )}
          {output != null && (
            <div className="grid min-w-0 grid-cols-1 gap-1">
              <span className="text-caption text-muted-foreground">{props.status === "failed" ? "错误" : "结果"}</span>
              {output}
            </div>
          )}
          {children}
        </div>
      )}
    </Trace>
  );
}
