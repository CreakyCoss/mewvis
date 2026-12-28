import { ArrowUp, ArrowDown, Plus, Trash2 } from "lucide-react";
import { nodes, type Part, type Selection } from "../../../editor/protocol";
import { shift } from "./tools";
import { Condition } from "./RuleCondition";
import { buildPart, nextPart, type RuleContext } from "./rule-options";
import { PartFields } from "./RuleArguments";
export function Targets({
  ctx,
  value,
  save,
  editJson,
}: {
  ctx: RuleContext;
  value?: Selection;
  save: (s?: Selection) => void;
  editJson: () => void;
}) {
  const objects = nodes(ctx.scene.root),
    prototypes = ctx.snap.game.prototypes;
  const components = ctx.snap
    .describe()
    .definitions.filter((d) => d.kind === "component");
  if (!value)
    return (
      <button
        onClick={() =>
          save({
            from: { type: "nodes", component: components[0].type },
            pick: { mode: "first", count: 1 },
          })
        }
      >
        <Plus />
        添加目标选择
      </button>
    );
  const { from, pick, where, orderBy = [] } = value;
  function order(keys: NonNullable<Selection["orderBy"]>) {
    const next = { ...value! };
    if (!keys.length) delete next.orderBy;
    else next.orderBy = keys;
    save(next);
  }
  const query = ctx.snap
    .describe()
    .definitions.find((d) => d.kind === "query" && d.type === "core.value");
  return (
    <div className="gs-stack">
      <h3>选择目标</h3>
      <div className="gs-pair">
        <label className="gs-field">
          对象来源
          <select
            value={from.type}
            onChange={(e) => {
              const key = e.target.value;
              save({
                ...value,
                from:
                  key === "nodes"
                    ? { type: "nodes", component: components[0].type }
                    : key === "instances"
                      ? { type: "instances", prototypeId: prototypes[0].id }
                      : {
                          type: "children",
                          parent: { ref: "node", id: objects[0].id },
                        },
              });
            }}
          >
            <option value="nodes">组件类型</option>
            <option disabled={ctx.domain !== "scene"} value="children">
              容器子项
            </option>
            <option value="instances" disabled={!prototypes.length}>
              原型实例
            </option>
          </select>
        </label>
        <label className="gs-field">
          查找范围
          {from.type === "nodes" ? (
            <select
              value={from.component}
              onChange={(e) =>
                save({ ...value, from: { ...from, component: e.target.value } })
              }
            >
              {components.map((d) => (
                <option key={d.type} value={d.type}>
                  {d.label}
                </option>
              ))}
            </select>
          ) : from.type === "instances" ? (
            <select
              value={from.prototypeId}
              onChange={(e) =>
                save({
                  ...value,
                  from: { ...from, prototypeId: e.target.value },
                })
              }
            >
              {prototypes.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          ) : (
            <select
              value={from.parent.id}
              onChange={(e) =>
                save({
                  ...value,
                  from: {
                    ...from,
                    parent: { ref: "node", id: e.target.value },
                  },
                })
              }
            >
              {objects.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}
                </option>
              ))}
            </select>
          )}
        </label>
      </div>
      <div className="gs-pair">
        <label className="gs-field">
          选取方式
          <select
            value={pick.mode}
            onChange={(e) => {
              const mode = e.target.value as Selection["pick"]["mode"];
              save({
                ...value,
                pick:
                  mode === "player"
                    ? { mode, min: 1, max: 1 }
                    : mode === "all"
                      ? { mode }
                      : { mode, count: 1 },
              });
            }}
          >
            <option value="first">依次选取</option>
            <option value="random">随机</option>
            <option value="all">全部</option>
            <option value="player">玩家手选</option>
          </select>
        </label>
        {"count" in pick && (
          <label className="gs-field">
            数量
            <input
              type="number"
              value={pick.count}
              min={1}
              onChange={(e) =>
                save({
                  ...value,
                  pick: { ...pick, count: Number(e.target.value) },
                })
              }
            />
          </label>
        )}
        {pick.mode === "player" &&
          (["min", "max"] as const).map((k) => (
            <label className="gs-field" key={k}>
              {k === "min" ? "最少" : "最多"}
              <input
                type="number"
                value={pick[k]}
                min={1}
                onChange={(e) =>
                  save({
                    ...value,
                    pick: { ...pick, [k]: Number(e.target.value) },
                  })
                }
              />
            </label>
          ))}
      </div>
      {where && (
        <Condition
          ctx={{ ...ctx, local: "candidate" }}
          p={where}
          save={(v) => {
            const next = { ...value };
            if (v) next.where = v;
            else delete next.where;
            save(next);
          }}
        />
      )}
      <div className="gs-button-row">
        {!where && (
          <button
            onClick={() =>
              save({
                ...value,
                where: nextPart(ctx, "core.compare", "condition"),
              })
            }
          >
            筛选候选
          </button>
        )}
        {query && (
          <button
            onClick={() =>
              order([
                ...orderBy,
                { ...buildPart(ctx, query), direction: "asc" },
              ])
            }
          >
            <Plus />
            添加排序
          </button>
        )}
        <button onClick={editJson}>选择器 JSON</button>
        <button onClick={() => save()}>移除目标选择</button>
      </div>
      {orderBy.map((sort, i) => {
        const update = (part: Part, direction = sort.direction) =>
          order(
            orderBy.map((key, j) => (i === j ? { ...part, direction } : key)),
          );
        return (
          <section key={i} className="gs-rule-card">
            <div className="gs-between">
              <strong>排序 {i + 1}</strong>
              <div className="gs-button-row">
                <button
                  className="gs-icon"
                  aria-label="排序上移"
                  disabled={i === 0}
                  onClick={() => order(shift(orderBy, i, i - 1))}
                >
                  <ArrowUp />
                </button>
                <button
                  className="gs-icon"
                  aria-label="排序下移"
                  disabled={i + 1 === orderBy.length}
                  onClick={() => order(shift(orderBy, i, i + 1))}
                >
                  <ArrowDown />
                </button>
                <button
                  className="gs-icon"
                  aria-label="移除排序"
                  onClick={() => order(orderBy.filter((_, j) => i !== j))}
                >
                  <Trash2 />
                </button>
              </div>
            </div>
            <PartFields
              ctx={{ ...ctx, local: "candidate" }}
              part={sort}
              label="排序依据"
              kind="query"
              set={(v) => update(v)}
            />
            <label className="gs-field">
              顺序
              <select
                aria-label="排序方向"
                value={sort.direction}
                onChange={(e) =>
                  update(sort, e.target.value === "desc" ? "desc" : "asc")
                }
              >
                <option value="asc">从小到大</option>
                <option value="desc">从大到小</option>
              </select>
            </label>
          </section>
        );
      })}
    </div>
  );
}
