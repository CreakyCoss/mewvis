import { ArrowRight, Flag } from "lucide-react";
import {
  actionReason,
  actor,
  type Run,
} from "../../../game-design/shared/turns/engine";
import "./table.css";

export function ResourceTable({
  run,
  execute,
  autoStep,
  busy = false,
  readOnly = false,
  cursor = -1,
  setCursor,
}: {
  run: Run;
  execute(action: string): void;
  autoStep(): void;
  busy?: boolean;
  readOnly?: boolean;
  cursor?: number;
  setCursor?(step: number): void;
}) {
  const { model } = run;
  const replaying = cursor >= 0;
  const latest = run.entries.length - 1;
  const index = replaying ? Math.min(cursor, latest) : latest;
  const entry = run.entries[index];
  const state = entry.state;
  const player = actor(state);
  const locked = busy || readOnly || replaying;
  return (
    <section className="resource-table" aria-label="资源发展试玩">
      <header className="resource-table-header">
        <div>
          <p>
            第 {state.round} / {model.flow.maxRounds} 轮 · {player.name}
          </p>
          <h1>{model.name}</h1>
        </div>
        <strong>剩余 {state.remaining} 次行动</strong>
      </header>
      {(replaying || readOnly) && setCursor && (
        <div className="notice-banner">
          <strong>
            {readOnly ? "实验样本回放" : "历史回放"} · 第 {index} 步
          </strong>
          <input
            type="range"
            aria-label="资源试玩回放步骤"
            min={0}
            max={latest}
            value={index}
            disabled={busy}
            onChange={(event) => setCursor(Number(event.target.value))}
          />
          <button
            className="text-button"
            disabled={busy || (readOnly && index === latest)}
            onClick={() => setCursor(readOnly ? latest : -1)}
          >
            {readOnly ? "查看结算" : "返回最新状态"}
          </button>
        </div>
      )}
      <div className="resource-table-layout">
        <section className="settings-section">
          <h2>资源与进度</h2>
          <dl className="resource-values">
            {model.fields.map((field) => (
              <div key={field.id}>
                <dt>{field.name}</dt>
                <dd>{player.values[field.id]}</dd>
              </div>
            ))}
          </dl>
          {model.goals.map((goal) => (
            <label className="resource-goal" key={goal.id}>
              <Flag size={16} aria-hidden="true" />
              <span>
                {goal.name} · {player.values[goal.field]} / {goal.threshold}
              </span>
              <progress
                value={Math.max(0, player.values[goal.field])}
                max={goal.threshold}
              />
            </label>
          ))}
          {state.outcome && (
            <p className="readiness-success" role="status">
              {state.outcome.kind === "won"
                ? "目标已达成"
                : state.outcome.reason}
            </p>
          )}
        </section>
        <section className="settings-section">
          <h2>选择行动</h2>
          <div className="resource-actions">
            {model.actions.map((action) => {
              const reason = actionReason(model, state, action);
              return (
                <button
                  key={action.id}
                  disabled={locked || !!reason}
                  onClick={() => execute(action.id)}
                >
                  <span>
                    <strong>{action.name}</strong>
                    <small>{reason || action.description}</small>
                  </span>
                  <ArrowRight size={17} aria-hidden="true" />
                </button>
              );
            })}
          </div>
          <div className="resource-tools">
            <button
              className="button"
              disabled={locked || !!state.outcome}
              onClick={() => execute("__end_turn")}
            >
              结束行动
            </button>
            <button
              className="button"
              disabled={locked || !!state.outcome}
              onClick={autoStep}
            >
              策略单步
            </button>
          </div>
        </section>
      </div>
      <section
        className="settings-section resource-last-action"
        aria-live="polite"
      >
        <h2>最近操作 · {entry.title}</h2>
        {entry.notes.map((note, index) => (
          <p key={index}>{note}</p>
        ))}
      </section>
    </section>
  );
}
