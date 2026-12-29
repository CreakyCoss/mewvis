import { Trace, type TraceProps } from "../ui/trace";

/** Show the summary supplied by the application. */
export function Reasoning({
  title = "过程摘要",
  seconds,
  children,
  ...props
}: Omit<TraceProps, "title" | "meta"> & { title?: string; seconds?: number }) {
  return (
    <Trace {...props} title={title} meta={seconds != null ? seconds + " 秒" : undefined}>
      {children != null && children !== false && (
        <div className="whitespace-pre-wrap text-muted-foreground">{children}</div>
      )}
    </Trace>
  );
}
