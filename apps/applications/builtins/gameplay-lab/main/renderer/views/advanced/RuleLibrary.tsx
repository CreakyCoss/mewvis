import { useMemo, useState } from "react";
import { BookOpen, ChevronRight } from "lucide-react";
import { nodes, byId } from "../../../editor/protocol";
import { entries, planEntry, type EntryKey } from "../../rule-library";
import type { EditReceipt } from "../../contracts";
import { feedback } from "../shared/Input";
import { nodeTarget, labelRule, type InspectorProps } from "./tools";
import { Sheet } from "./Sheet";
export function RuleLibrary({
  snap,
  host,
  scene,
  close,
  custom,
}: InspectorProps & { close: () => void; custom: () => void }) {
  const [search, set] = useState(""),
    [all, show] = useState(false);
  const [examining, review] = useState<EntryKey>();
  const [values, choose] = useState<Record<string, Record<string, string>>>({});
  const [error, notify] = useState("");
  const allNodes = nodes(scene.root);
  const current = snap.target;
  const [owner, select] = useState(() =>
    current.kind === "node"
      ? current.id
      : current.kind === "rule" && current.sceneId === scene.id
        ? (byId(scene.rules, current.id)?.ownerId ?? "")
        : "",
  );
  const cards = useMemo(
    () =>
      entries.map((item) => ({
        ...item,
        plan: planEntry(
          owner ? { ...snap, target: nodeTarget(scene.id, owner) } : snap,
          item.id,
          values[item.id],
        ),
      })),
    [snap, values, owner, scene.id],
  );
  const visible = cards.filter((c) =>
    search.trim()
      ? (c.label + c.summary).includes(search.trim())
      : !owner || all || c.plan.state !== "unavailable",
  );
  const view = (id: string) => {
    close();
    host.focus({ kind: "rule", id, sceneId: scene.id });
  };
  function send(r: EditReceipt, id: string) {
    if (r.status === "accepted") view(id);
    else notify(feedback(r) || "内容未变化");
  }
  return (
    <Sheet title="从规则库添加" close={close}>
      <label className="gs-field">
        添加到组件
        <select
          aria-label="添加到组件"
          value={owner}
          onChange={(e) => {
            select(e.target.value);
            review(undefined);
            choose({});
            notify("");
          }}
        >
          <option value="" disabled>
            请选择场景内的组件
          </option>
          {allNodes.map((n) => (
            <option key={n.id} value={n.id}>
              {n.name} · {n.id}
            </option>
          ))}
        </select>
      </label>
      <input
        aria-label="搜索规则库"
        type="search"
        value={search}
        placeholder="搜索移动、落地、结局…"
        onChange={(e) => set(e.target.value)}
      />
      <div className="gs-between">
        <label className="gs-inline">
          <input
            type="checkbox"
            checked={all}
            onChange={(e) => show(e.target.checked)}
          />
          显示不适用的条目
        </label>
        <button
          onClick={() => {
            if (owner) host.focus(nodeTarget(scene.id, owner));
            custom();
          }}
        >
          自定义规则
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {!visible.length && (
        <p>当前没有匹配的条目。可查看全部，或直接编写自定义规则。</p>
      )}
      {visible.map(({ id, label, summary, plan }) => (
        <section className="gs-rule-card" key={id}>
          <h3>
            <BookOpen />
            {label}
          </h3>
          <p>{summary}</p>
          {plan.state === "unavailable" ? (
            <small>{plan.reason}</small>
          ) : plan.state === "input" ? (
            <label className="gs-field">
              {plan.label}
              <select
                aria-label={plan.label}
                value=""
                onChange={(e) =>
                  choose({ ...values, [id]: { [plan.field]: e.target.value } })
                }
              >
                <option disabled value="">
                  请选择
                </option>
                {plan.choices.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          ) : plan.state === "existing" ? (
            <button onClick={() => view(plan.existing[0].id)}>
              查看已有规则
              <ChevronRight />
            </button>
          ) : (
            <>
              {values[id] && (
                <button onClick={() => choose({ ...values, [id]: {} })}>
                  重新选择
                </button>
              )}
              {plan.state === "review" && examining !== id ? (
                <button onClick={() => review(id)}>查看差异</button>
              ) : (
                <>
                  {plan.detail && <p>{plan.detail}</p>}
                  {plan.state === "review" && (
                    <div className="gs-stack">
                      {plan.existing.map((r) => (
                        <button key={r.id} onClick={() => view(r.id)}>
                          已有 · {labelRule(snap, r)}
                          {r.when ? "（有条件）" : ""}
                        </button>
                      ))}
                      {plan.rules.map((r) => (
                        <small key={r.id}>新增 · {labelRule(snap, r)}</small>
                      ))}
                    </div>
                  )}
                  <button
                    className="gs-primary"
                    onClick={() =>
                      send(
                        host.submit(snap.stamp, plan.command),
                        plan.rules[0].id,
                      )
                    }
                  >
                    {plan.state === "review" ? "仍然添加" : "添加" + label} ·{" "}
                    {plan.rules.length} 条
                  </button>
                </>
              )}
            </>
          )}
        </section>
      ))}
    </Sheet>
  );
}
