import { useState } from "react";
import { ArrowUp, ArrowDown, Plus, Trash2, Code2 } from "lucide-react";
import {
  nodes,
  isObject,
  type Predicate,
  type Rule,
  type Selection,
} from "../../../editor/protocol";
import { feedback } from "../shared/Input";
import { ruleOwner, shift, type InspectorProps } from "./tools";
import { Sheet } from "./Sheet";
import { Condition } from "./RuleCondition";
import { Targets } from "./RuleTargets";
import { nextPart, type RuleContext } from "./rule-options";
import { PartFields, JsonField } from "./RuleArguments";
export function RuleEditor(
  props: InspectorProps & { close: () => void; current?: Rule },
) {
  const { snap, scene, host, current, close } = props;
  const owner = ruleOwner(snap);
  const domain = owner.prototypeId
    ? "prototype"
    : owner.sceneId
      ? "scene"
      : "game";
  const [stamp] = useState(snap.stamp);
  const [draft, setDraft] = useState<Rule>(() => {
    if (current) return structuredClone(current);
    const [id] = snap.planIds([{ kind: "rule", ...owner, base: "rule" }]);
    const subject =
      snap.target.kind === "node" ? snap.target.id : scene.root.id;
    const ctx: RuleContext = {
      ...props,
      domain,
      subject,
      prototypeId: owner.prototypeId,
    };
    return {
      id,
      ...(domain === "scene" ? { ownerId: subject } : {}),
      on: nextPart(
        ctx,
        domain === "game" ? "core.signal" : "core.command",
        "event",
      ),
      then: [nextPart(ctx, "core.report", "action")],
    };
  });
  const ctx: RuleContext = {
    ...props,
    domain,
    subject: draft.ownerId,
    prototypeId: draft.ownerPrototypeId ?? owner.prototypeId,
  };
  const [raw, setRaw] = useState<string>();
  const [error, notify] = useState("");
  const [choice, editChoice] = useState(false);
  const owners = [
    ...nodes(scene.root).map((o) => ({ ownerId: o.id, label: o.name })),
    ...snap.game.prototypes.map((o) => ({
      ownerPrototypeId: o.id,
      label: "实例 · " + o.name,
    })),
  ];
  const ownerIndex = owners.findIndex((o) =>
    "ownerId" in o
      ? o.ownerId === draft.ownerId
      : o.ownerPrototypeId === draft.ownerPrototypeId,
  );
  function save() {
    let rule = draft;
    if (raw !== undefined) {
      try {
        const parsed = JSON.parse(raw);
        if (!isObject(parsed)) throw Error("规则应为对象");
        rule = { ...parsed, id: draft.id } as Rule;
      } catch (e) {
        notify(e instanceof Error ? e.message : "请输入有效的规则");
        return;
      }
    }
    const r = host.submit(
      stamp,
      current
        ? { type: "replaceRule", ...owner, ruleId: current.id, rule }
        : { type: "insertRule", ...owner, rule },
    );
    if (r.status === "accepted" || r.status === "unchanged") {
      close();
      host.focus({ kind: "rule", id: rule.id, ...owner });
    } else notify(feedback(r));
  }
  function patch(key: "when" | "select", v?: Predicate | Selection) {
    const next = { ...draft };
    if (!v) delete next[key];
    else Object.assign(next, { [key]: v });
    setDraft(next);
  }
  return (
    <Sheet title={current ? "编辑规则" : "自定义规则"} close={close} wide>
      <div className="gs-between">
        <small>
          {domain === "scene"
            ? "场景 · " + scene.name
            : domain === "game"
              ? "整局规则"
              : "原型内的全部实例"}
          　{draft.id}
        </small>
        {raw === undefined ? (
          <button onClick={() => setRaw(JSON.stringify(draft, null, 2))}>
            <Code2 />
            编辑规则 JSON
          </button>
        ) : (
          <button
            onClick={() => {
              setRaw(undefined);
              notify("");
            }}
          >
            放弃 JSON 改动，回到表单
          </button>
        )}
      </div>
      {raw !== undefined ? (
        <textarea
          spellCheck={false}
          className="gs-code"
          aria-label="规则 JSON"
          value={raw}
          onChange={(e) => setRaw(e.target.value)}
        />
      ) : (
        <>
          <div className="gs-pair">
            {domain === "scene" && (
              <label className="gs-field">
                规则归属
                <select
                  aria-label="规则归属"
                  value={ownerIndex}
                  onChange={(e) => {
                    const { ownerId, ownerPrototypeId, ...rest } = draft;
                    const { label, ...source } = owners[Number(e.target.value)];
                    setDraft({ ...rest, ...source });
                  }}
                >
                  {owners.map((o, i) => (
                    <option key={i} value={i}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="gs-field">
              优先级
              <input
                type="number"
                value={draft.priority ?? 0}
                onChange={(e) =>
                  setDraft({ ...draft, priority: Number(e.target.value) })
                }
              />
            </label>
          </div>
          <section className="gs-rule-card">
            <h3>何时触发</h3>
            <PartFields
              ctx={ctx}
              label="事件"
              kind="event"
              part={draft.on}
              set={(on) => setDraft({ ...draft, on })}
            />
          </section>
          {draft.when ? (
            <section className="gs-rule-card">
              <h3>执行条件</h3>
              <Condition
                ctx={ctx}
                p={draft.when}
                save={(v) => patch("when", v)}
              />
            </section>
          ) : (
            <button
              onClick={() =>
                patch("when", nextPart(ctx, "core.compare", "condition"))
              }
            >
              <Plus />
              添加条件
            </button>
          )}
          {domain !== "game" && (
            <Targets
              ctx={ctx}
              value={draft.select}
              save={(v) => patch("select", v)}
              editJson={() => editChoice(true)}
            />
          )}
          {choice && (
            <JsonField
              label="目标选择"
              value={draft.select}
              close={() => editChoice(false)}
              apply={(v) => {
                setRaw(JSON.stringify({ ...draft, select: v }, null, 2));
              }}
            />
          )}
          <h3>依次执行</h3>
          {draft.then.map((part, i) => (
            <section key={i + ":" + part.type} className="gs-rule-card">
              <div className="gs-between">
                <strong>动作 {i + 1}</strong>
                <div className="gs-button-row">
                  <button
                    className="gs-icon"
                    aria-label="动作上移"
                    disabled={!i}
                    onClick={() =>
                      setDraft({ ...draft, then: shift(draft.then, i, i - 1) })
                    }
                  >
                    <ArrowUp />
                  </button>
                  <button
                    className="gs-icon"
                    aria-label="动作下移"
                    disabled={i === draft.then.length - 1}
                    onClick={() =>
                      setDraft({ ...draft, then: shift(draft.then, i, i + 1) })
                    }
                  >
                    <ArrowDown />
                  </button>
                  <button
                    className="gs-icon gs-danger"
                    aria-label="移除动作"
                    disabled={draft.then.length === 1}
                    onClick={() =>
                      setDraft({
                        ...draft,
                        then: draft.then.filter((_, j) => i !== j),
                      })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
              <PartFields
                ctx={ctx}
                label={"执行动作 " + (i + 1)}
                kind="action"
                part={part}
                set={(v) =>
                  setDraft({
                    ...draft,
                    then: draft.then.map((x, j) => (j === i ? v : x)),
                  })
                }
              />
            </section>
          ))}
          <button
            onClick={() =>
              setDraft({
                ...draft,
                then: [...draft.then, nextPart(ctx, "core.report", "action")],
              })
            }
          >
            <Plus />
            添加动作
          </button>
        </>
      )}
      <footer>
        {error && <p role="alert">{error}</p>}
        <button onClick={close}>取消</button>
        <button
          className="gs-primary"
          onClick={(e) => {
            for (const field of e.currentTarget
              .closest("dialog")
              ?.querySelectorAll("input,select") ?? []) {
              if (!(field as HTMLInputElement).reportValidity()) return;
            }
            save();
          }}
        >
          {current ? "应用修改" : "添加规则"}
        </button>
      </footer>
    </Sheet>
  );
}
