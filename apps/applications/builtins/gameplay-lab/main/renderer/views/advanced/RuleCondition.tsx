import { Plus } from "lucide-react";
import type { Predicate } from "../../../editor/protocol";
import { nextPart, type RuleContext } from "./rule-options";
import { PartFields } from "./RuleArguments";
export function Condition({
  ctx,
  p,
  save,
}: {
  ctx: RuleContext;
  p: Predicate;
  save: (p?: Predicate) => void;
}) {
  const add = () => nextPart(ctx, "core.compare", "condition");
  if ("type" in p)
    return (
      <div className="gs-condition">
        <PartFields
          ctx={ctx}
          part={p}
          label="判断方式"
          kind="condition"
          set={save}
        />
        <div className="gs-button-row">
          <button onClick={() => save({ not: p })}>取反</button>
          <button onClick={() => save({ all: [p, add()] })}>并且</button>
          <button onClick={() => save({ any: [p, add()] })}>或者</button>
          <button className="gs-danger" onClick={() => save()}>
            移除条件
          </button>
        </div>
      </div>
    );
  if ("not" in p)
    return (
      <div className="gs-condition">
        <button onClick={() => save(p.not)}>取消取反</button>
        <Condition
          ctx={ctx}
          p={p.not}
          save={(v) => save(v ? { not: v } : undefined)}
        />
      </div>
    );
  const list = "all" in p ? p.all : p.any;
  const group = (items: Predicate[]) =>
    "all" in p ? { all: items } : { any: items };
  return (
    <div className="gs-condition">
      <select
        aria-label="组合方式"
        value={"all" in p ? "all" : "any"}
        onChange={(e) =>
          save(e.target.value === "all" ? { all: list } : { any: list })
        }
      >
        <option value="all">同时满足</option>
        <option value="any">满足任意一个</option>
      </select>
      {list.map((c, i) => (
        <Condition
          key={i}
          ctx={ctx}
          p={c}
          save={(v) => {
            const items = list.slice();
            if (v) items[i] = v;
            else items.splice(i, 1);
            save(items.length > 1 ? group(items) : items[0]);
          }}
        />
      ))}
      <button onClick={() => save(group([...list, add()]))}>
        <Plus />
        继续添加条件
      </button>
    </div>
  );
}
