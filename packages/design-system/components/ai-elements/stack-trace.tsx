import { Trace } from "../ui/trace";
type StackTraceProps = {
  message: string;
  frames: readonly { name: string; location: string }[];
  onOpen?: (location: string) => void;
  defaultOpen?: boolean;
};

export function StackTrace({ message, frames, onOpen, defaultOpen = true }: StackTraceProps) {
  return (
    <Trace status="failed" title={message} defaultOpen={defaultOpen} meta={frames.length + " 帧"}>
      {frames.length > 0 && (
        <ol className="grid min-w-0 grid-cols-1 gap-1">
          {frames.map(({ name, location }, index) => {
            const row =
              "flex w-full min-w-0 flex-wrap justify-between gap-x-3 py-1.5 text-left font-mono text-caption wrap-anywhere";
            const body = (
              <>
                <span>{name}</span>
                <span
                  className={onOpen ? "text-primary underline-offset-2 group-hover:underline" : "text-muted-foreground"}
                >
                  {location}
                </span>
              </>
            );
            return (
              <li key={index}>
                {onOpen ? (
                  <button
                    type="button"
                    className={row + " app-touch-target app-control-focus group cursor-pointer rounded-tag"}
                    onClick={() => onOpen(location)}
                  >
                    {body}
                  </button>
                ) : (
                  <div className={row}>{body}</div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </Trace>
  );
}
