import { useState, useMemo, useSyncExternalStore } from "react";
import { ArrowRight, Undo2, RotateCcw } from "lucide-react";
import type { TrialProps, TrialSummary } from "../contracts";
import { Controls } from "../views/player/Player";
function text(value: string | number | boolean | undefined) {
  return value === undefined
    ? "—"
    : typeof value === "boolean"
      ? value
        ? "是"
        : "否"
      : String(value);
}
export function TrialPanel({ host, restart, canRepeat }: TrialProps) {
  const state = useSyncExternalStore(host.subscribe, host.read);
  const trial = useMemo(() => host.summarize(), [host, state]);
  const [reference, remember] = useState<TrialSummary>();
  const [metric, watch] = useState("");
  const selected =
    trial.metrics.find((m) => m.id === metric) ?? trial.metrics[0];
  const old = reference?.metrics.find((m) => m.id === selected?.id);
  const before = selected?.values[0],
    after = selected?.values.at(-1);
  const difference =
    typeof before === "number" && typeof after === "number"
      ? after - before
      : undefined;
  return (
    <div className="gs-renderer gs-trial">
      <div className="gs-stack">
        <h3>选择操作</h3>
        <Controls
          key={state.projection.runId + ":" + state.projection.revision}
          host={host}
          state={state}
        />
        {host.advance && !trial.outcome && (
          <button onClick={() => host.advance?.(1)}>推进一刻</button>
        )}
        <div className="gs-button-row">
          <button onClick={host.rewind} disabled={trial.labels.length === 1}>
            <Undo2 />
            退一步
          </button>
          <button onClick={() => restart(false)}>
            <RotateCcw />
            重新试算
          </button>
        </div>
        {canRepeat && (
          <button onClick={() => restart(true)}>载入上局操作</button>
        )}
        <button
          className="gs-primary"
          disabled={trial.labels.length === 1}
          onClick={() => {
            remember(trial);
            restart(false);
          }}
        >
          留作对照并重算
        </button>
        {reference && (
          <button onClick={() => remember(undefined)}>清除对照</button>
        )}
      </div>
      <section className="gs-stack">
        {!!selected && (
          <>
            <label className="gs-field">
              <span>观察数值</span>
              <select
                value={selected.id}
                onChange={(e) => watch(e.target.value)}
              >
                {trial.metrics.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="gs-measure">
              <strong>{text(before)}</strong>
              <ArrowRight />
              <strong>{text(after)}</strong>
              {difference !== undefined && (
                <span>
                  变化 {difference > 0 ? "+" : ""}
                  {difference}
                </span>
              )}
            </div>
          </>
        )}
        {trial.note && <p role="alert">{trial.note}</p>}
        {trial.outcome && <p role="status">{trial.outcome}</p>}
        <table>
          <thead>
            <tr>
              <th>步骤</th>
              <th>本次</th>
              {reference && <th>对照</th>}
            </tr>
          </thead>
          <tbody>
            {Array.from(
              {
                length: Math.max(
                  trial.labels.length,
                  reference?.labels.length ?? 0,
                ),
              },
              (_, i) => (
                <tr key={i}>
                  <td>{i}</td>
                  {[trial, ...(reference ? [reference] : [])].map((s, j) => (
                    <td key={j}>
                      {s.labels[i] ?? "—"}{" "}
                      <strong>{text((j ? old : selected)?.values[i])}</strong>
                      {s.reports[i]?.map((v, k) => (
                        <small key={k}>{v}</small>
                      ))}
                    </td>
                  ))}
                </tr>
              ),
            )}
          </tbody>
        </table>
        <small>此试算独立于试玩和项目修改，使用种子 {trial.seed}。</small>
      </section>
    </div>
  );
}
