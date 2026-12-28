import { ArrowUp, ArrowDown, Copy, Trash2, PencilLine } from "lucide-react";
import type { Part, Rule } from "../../../editor/protocol";
import { ruleOwner, ruleList, labelRule, type InspectorProps } from "./tools";
export function RuleInspector({
  ctx,
  r,
  open,
}: {
  ctx: InspectorProps;
  r: Rule;
  open: () => void;
}) {
  const { host, snap, perform } = ctx;
  const scope = ruleOwner(snap),
    list = ruleList(snap, snap.target);
  const index = list.indexOf(r),
    d = snap.readOnly;
  const definitions = snap.describe().definitions;
  function label(kind: string, p: Part) {
    return (
      definitions.find((def) => def.kind === kind && def.type === p.type)
        ?.label ?? p.type
    );
  }
  const move = (index: number) =>
    perform({ type: "moveRule", ...scope, ruleId: r.id, index });
  return (
    <>
      <button className="gs-primary" onClick={open} disabled={d}>
        <PencilLine />
        编辑规则
      </button>
      {r.ownerId && (
        <button
          onClick={() =>
            host.focus({ kind: "node", sceneId: snap.sceneId, id: r.ownerId! })
          }
        >
          定位所属组件 · {r.ownerId}
        </button>
      )}
      <section className="gs-stack">
        <h3>{labelRule(snap, r)}</h3>
        <p>
          触发 · {label("event", r.on)}　优先级 {r.priority ?? 0}
        </p>
        {r.when && (
          <details>
            <summary>执行条件</summary>
            <pre>{JSON.stringify(r.when, null, 2)}</pre>
          </details>
        )}
        {r.select && (
          <details>
            <summary>选择目标</summary>
            <pre>{JSON.stringify(r.select, null, 2)}</pre>
          </details>
        )}
        {r.then.map((p, i) => (
          <details key={i}>
            <summary>
              {i + 1}. {label("action", p)}
            </summary>
            <pre>{JSON.stringify(p.args, null, 2)}</pre>
          </details>
        ))}
      </section>
      <div className="gs-button-row">
        <button disabled={d || index < 1} onClick={() => move(index - 1)}>
          <ArrowUp />
          上移
        </button>
        <button
          disabled={d || index >= list.length - 1}
          onClick={() => move(index + 1)}
        >
          <ArrowDown />
          下移
        </button>
        <button
          disabled={d}
          onClick={() => {
            const [id] = snap.planIds([{ kind: "rule", base: r.id, ...scope }]);
            perform(
              {
                type: "insertRule",
                ...scope,
                rule: { ...r, id },
                index: index + 1,
              },
              { kind: "rule", ...scope, id },
            );
          }}
        >
          <Copy />
          复制
        </button>
        <button
          className="gs-danger"
          disabled={d}
          onClick={() =>
            perform(
              { type: "removeRule", ruleId: r.id, ...scope },
              undefined,
              true,
            )
          }
        >
          <Trash2 />
          删除规则
        </button>
      </div>
    </>
  );
}
