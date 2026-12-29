import type { ReactNode } from "react";
import { cn } from "../../lib/utils";
import { Progress } from "../ui/progress";
import { Task, type TaskProps } from "./task";

export type PlanProps = {
  title: string;
  tasks: readonly (TaskProps & { id: string })[];
  children?: ReactNode;
  className?: string;
};
export function Plan({ title, tasks, children, className }: PlanProps) {
  const done = tasks.filter((task) => task.status === "completed").length;
  return (
    <section
      data-slot="plan"
      aria-label={title}
      className={cn("grid w-full min-w-0 grid-cols-1 gap-2 text-label", className)}
    >
      <div className="flex items-center justify-between gap-2">
        <strong className="min-w-0 font-medium wrap-anywhere">{title}</strong>
        <span className="shrink-0 text-caption text-muted-foreground tabular-nums">
          {done} / {tasks.length}
        </span>
      </div>
      <Progress aria-label={title} value={tasks.length ? (100 * done) / tasks.length : 0} />
      <ol>
        {tasks.map(({ id, ...task }) => (
          <li key={id}>
            <Task {...task} />
          </li>
        ))}
      </ol>
      {children}
    </section>
  );
}
