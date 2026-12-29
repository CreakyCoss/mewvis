import { Bot } from "lucide-react";
import type { ReactNode } from "react";
import { Trace, type TraceProps } from "../ui/trace";

type SubagentProps = Omit<TraceProps, "title"> & { name: string; avatar?: ReactNode; task: string };
export function Subagent({ name, avatar, task, children, ...props }: SubagentProps) {
  return (
    <Trace
      {...props}
      title={
        <span className="flex min-w-0 items-center gap-2">
          <span
            className="grid size-7 shrink-0 place-items-center overflow-hidden rounded-full bg-primary-subtle text-primary"
            aria-hidden
          >
            {avatar ?? <Bot className="size-icon" />}
          </span>
          <span className="grid min-w-0 gap-0.5">
            <span>{name}</span>
            <span className="text-caption font-normal text-muted-foreground">{task}</span>
          </span>
        </span>
      }
    >
      {children}
    </Trace>
  );
}
