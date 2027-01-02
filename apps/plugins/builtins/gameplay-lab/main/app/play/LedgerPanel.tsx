import { X, ArrowRight } from "lucide-react";
import { useState } from "react";
import type { EditTarget } from "../../editor/protocol";
import { ledger } from "./ledger";
import { stopMessage, type ReplayResult } from "./replay";
import type { RunSession } from "./run-session";
export function LedgerPanel({
  session,
  comparison,
  close,
  locate,
}: {
  session: RunSession;
  comparison?: ReplayResult;
  close: () => void;
  locate?: (t: EditTarget) => void;
}) {
  const [limit, more] = useState(40);
  const history = session.history();
  const offset = Math.max(0, history.length - limit);
  const compared = new Map(
    comparison?.comparison.map((c) => [c.entry, c.before]),
  );
  return (
    <aside className="gs-ledger">
      <header>
        <h2>操作记录</h2>
        <button aria-label="关闭记录" onClick={close}>
          <X />
        </button>
      </header>
      <small>起始种子 {session.seed}</small>
      {comparison?.blocked && (
        <p className="gs-danger">复测在{stopMessage(comparison.blocked)}</p>
      )}
      {!history.length && !comparison?.blocked && (
        <p>操作后，记录会显示在这里。</p>
      )}
      {offset > 0 && (
        <button onClick={() => more(limit + 40)}>显示更早的记录</button>
      )}
      {history.slice(offset).map((r, i) => {
        const changes = ledger(session.plan.game, r.records, compared.get(r));
        return (
          <details key={i + offset} open={i + offset === history.length - 1}>
            <summary>
              {i + offset + 1}. {r.label}
              {r.ticks ? " · " + r.ticks + " 刻" : ""}
            </summary>
            {changes.map(({ label, now, before, different }, j) => (
              <div className="gs-change-row" key={j}>
                <div>
                  <strong>{label}</strong>
                  <p>
                    {now
                      ? String(now.before) + " → " + String(now.after)
                      : "本次未发生"}
                  </p>
                  {different && (
                    <small>
                      {before
                        ? "原局 " +
                          String(before.before) +
                          " → " +
                          String(before.after)
                        : "本次新增"}
                    </small>
                  )}
                </div>
                {now?.rule && locate && (
                  <button
                    aria-label={"定位规则 " + now.rule.id}
                    title="返回编辑并定位规则"
                    onClick={() => locate(now.rule!)}
                  >
                    <ArrowRight />
                  </button>
                )}
              </div>
            ))}
            {r.records
              .flatMap((t) => t.draws)
              .map((draw, j) => (
                <small key={j}>
                  抽取 {draw.min}–{draw.max}　结果 {draw.value}
                </small>
              ))}
            {r.records
              .flatMap((t) => t.reports)
              .map((line, j) => (
                <p key={j}>{line}</p>
              ))}
          </details>
        );
      })}
    </aside>
  );
}
