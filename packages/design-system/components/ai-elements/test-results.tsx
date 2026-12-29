import { Trace, TraceIndicator, type TraceStatus } from "../ui/trace";
import { CodeBlock } from "../ui/code-block";

export type TestResult = { id: string; name: string; status: TraceStatus; durationMs?: number; error?: string };
export type TestSuite = { id: string; name: string; results: readonly (TestResult | TestSuite)[] };
type TestResultsProps = { title: string; results: TestSuite["results"]; defaultOpen?: boolean };

function collectCases(item: TestResult | TestSuite): TestResult[] {
  return "results" in item ? item.results.flatMap(collectCases) : [item];
}

export function TestResults({ title, results, ...props }: TestResultsProps) {
  const cases = results.flatMap(collectCases);
  const passed = cases.filter((item) => item.status === "completed").length;
  const status = cases.some((item) => item.status === "failed")
    ? "failed"
    : cases.some((item) => item.status === "running")
      ? "running"
      : cases.length && passed === cases.length
        ? "completed"
        : "pending";
  return (
    <Trace title={title} status={status} meta={passed + " / " + cases.length + " 通过"} {...props}>
      <ul className="min-w-0 divide-y">
        {results.map((item) => {
          if ("results" in item)
            return (
              <li key={item.id} className="py-2">
                <TestResults title={item.name} results={item.results} />
              </li>
            );
          const { id, name, status: state, durationMs, error } = item;
          return (
            <li key={id} className="grid min-w-0 grid-cols-1 gap-1 py-2">
              <div className="flex items-center gap-2">
                <TraceIndicator status={state} />
                <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                {durationMs != null && (
                  <span className="text-caption text-muted-foreground tabular-nums">{durationMs} ms</span>
                )}
              </div>
              {error && <CodeBlock code={error} wrap className="text-destructive" />}
            </li>
          );
        })}
      </ul>
    </Trace>
  );
}
