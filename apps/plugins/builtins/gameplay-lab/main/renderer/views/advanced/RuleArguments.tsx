import { useState } from "react";
import { Plus, Minus, Code2 } from "lucide-react";
import {
  equal,
  isObject,
  type FieldSpec,
  type Fields,
  type Part,
  type Value,
} from "../../../editor/protocol";
import { buttonText } from "./tools";
import {
  availableBehaviors,
  buildPart,
  initial,
  options,
  type RuleContext,
} from "./rule-options";
import { Sheet } from "./Sheet";
export function JsonField({
  value,
  label,
  apply,
  close,
}: {
  value: unknown;
  label: string;
  apply: (v: Value) => void;
  close: () => void;
}) {
  const [draft, edit] = useState(JSON.stringify(value, null, 2)),
    [error, notify] = useState("");
  return (
    <Sheet title={"编辑" + label} close={close}>
      <textarea
        spellCheck={false}
        className="gs-code"
        aria-label={label + " JSON"}
        value={draft}
        onChange={(e) => edit(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      <footer>
        <button onClick={close}>取消</button>
        <button
          className="gs-primary"
          onClick={() => {
            try {
              const data = JSON.parse(draft);
              if (data === null) throw Error("请填写有效值");
              apply(data);
              close();
            } catch (e) {
              notify(e instanceof Error ? e.message : "格式无效");
            }
          }}
        >
          使用此值
        </button>
      </footer>
    </Sheet>
  );
}
function Argument({
  ctx,
  f,
  value,
  set,
}: {
  ctx: RuleContext;
  f: FieldSpec;
  value: Value;
  set: (next: Value) => void;
}) {
  const choices = options(ctx, f);
  const i = choices.findIndex((o) => equal(o.value, value));
  const picker =
    f.kind === "enum" ||
    f.kind === "scene" ||
    f.kind === "node" ||
    f.kind === "subject" ||
    f.kind === "prototype" ||
    f.kind === "variable";
  const expression = f.kind === "expression";
  const [json, show] = useState(false);
  const literal =
    typeof value === "number" ||
    typeof value === "string" ||
    typeof value === "boolean";
  const current = i >= 0 ? String(i) : literal && !picker ? typeof value : "";
  return (
    <div className="gs-argument">
      <div className="gs-field">
        <span>{f.label}</span>
        {(picker || expression) && (
          <select
            aria-label={expression ? f.label + "来源" : f.label}
            value={current}
            onChange={(e) => {
              const key = e.target.value;
              set(
                key === "string"
                  ? ""
                  : key === "number"
                    ? 0
                    : key === "boolean"
                      ? true
                      : choices[Number(key)].value,
              );
            }}
          >
            {current === "" && (
              <option disabled value="">
                {value === "" ? "请选择" : "当前表达式"}
              </option>
            )}
            {expression && (
              <>
                <option value="number">固定数值</option>
                <option value="string">文字</option>
                <option value="boolean">布尔值</option>
              </>
            )}
            {choices.map((c, i) => (
              <option key={i} value={i}>
                {c.name}
              </option>
            ))}
          </select>
        )}
        {!picker &&
          literal &&
          (typeof value === "boolean" ? (
            <input
              aria-label={f.label}
              type="checkbox"
              checked={value}
              onChange={(e) => set(e.target.checked)}
            />
          ) : typeof value === "number" ? (
            <input
              aria-label={f.label}
              type="number"
              step={f.kind === "integer" ? 1 : "any"}
              required
              defaultValue={value}
              onChange={(e) => {
                if (e.target.value !== "") set(Number(e.target.value));
              }}
            />
          ) : (
            <input
              aria-label={f.label}
              value={value}
              onChange={(e) => set(e.target.value)}
            />
          ))}
        {!literal && i < 0 && (
          <button className="gs-expr" onClick={() => show(true)}>
            <code>{JSON.stringify(value)}</code>
          </button>
        )}
      </div>
      <button
        title="编辑表达式"
        className="gs-icon"
        aria-label={"编辑" + f.label + "表达式"}
        onClick={() => show(true)}
      >
        <Code2 />
      </button>
      {json && (
        <JsonField
          value={value}
          label={f.label}
          apply={set}
          close={() => show(false)}
        />
      )}
    </div>
  );
}
function ScheduleFields({
  ctx,
  args,
  set,
}: {
  ctx: RuleContext;
  args: Fields;
  set: (args: Fields) => void;
}) {
  const trigger = isObject(args.trigger) ? args.trigger : {};
  const ticks = trigger.type === "ticks";
  const repeating = args.times === "forever" || Number(args.times) > 1;
  const game = args.scope === "game";
  const setTime = (key: string, value: Value) =>
    set({ ...args, trigger: { ...trigger, [key]: value } });
  const on = trigger.on as Part | undefined;
  const patchTimes = (times: Value) => {
    const next: Fields = { ...args, times };
    if (ticks && times !== 1 && !trigger.interval)
      next.trigger = { ...trigger, interval: 1 };
    set(next);
  };
  return (
    <section className="gs-condition">
      <label className="gs-field">
        触发方式
        <select
          aria-label="触发方式"
          value={ticks ? "ticks" : "event"}
          onChange={(e) => {
            const trigger: Fields =
              e.target.value === "ticks"
                ? { type: "ticks", after: 1 }
                : {
                    type: "event",
                    on: { type: "core.signal", args: { name: "signal" } },
                  };
            if (repeating && trigger.type === "ticks") trigger.interval = 1;
            set({ ...args, trigger });
          }}
        >
          <option value="ticks">按逻辑刻</option>
          <option value="event">按事件</option>
        </select>
      </label>
      {ticks ? (
        <>
          <div className="gs-pair">
            <label className="gs-field">
              首次等待刻数
              <input
                required
                type="number"
                min={1}
                value={Number(trigger.after)}
                onChange={(e) => setTime("after", Number(e.target.value))}
              />
            </label>
            {repeating && (
              <label className="gs-field">
                重复间隔刻数
                <input
                  required
                  type="number"
                  min={1}
                  value={Number(trigger.interval ?? 1)}
                  onChange={(e) => setTime("interval", Number(e.target.value))}
                />
              </label>
            )}
          </div>
          {!ctx.snap.game.clock && (
            <small>请先在游戏设置中启用逻辑时钟。</small>
          )}
        </>
      ) : (
        on && (
          <PartFields
            ctx={game ? { ...ctx, domain: "game" } : ctx}
            part={on}
            label="监听事件"
            kind="event"
            trigger
            set={(v) => setTime("on", v)}
          />
        )
      )}
      <div className="gs-pair">
        <label className="gs-field">
          重复方式
          <select
            aria-label="重复方式"
            value={args.times === "forever" ? "forever" : "count"}
            onChange={(e) =>
              patchTimes(e.target.value === "forever" ? "forever" : 1)
            }
          >
            <option value="count">指定次数</option>
            <option value="forever">持续触发</option>
          </select>
        </label>
        {args.times !== "forever" && (
          <label className="gs-field">
            触发次数
            <input
              type="number"
              required
              min={1}
              value={Number(args.times)}
              onChange={(e) => patchTimes(Number(e.target.value))}
            />
          </label>
        )}
      </div>
    </section>
  );
}
function EachFields({
  ctx,
  actions,
  save,
}: {
  ctx: RuleContext;
  actions: Part[];
  save: (v: Part[]) => void;
}) {
  return (
    <section className="gs-condition">
      <h3>对每个选中对象执行</h3>
      {actions.map((action, index) => (
        <div key={index} className="gs-stack">
          <PartFields
            ctx={{ ...ctx, local: "item" }}
            part={action}
            label={"逐项动作 " + (index + 1)}
            kind="action"
            nested
            set={(v) => save(actions.map((a, i) => (index === i ? v : a)))}
          />
          <button
            disabled={actions.length === 1}
            onClick={() => save(actions.filter((_, i) => i !== index))}
          >
            移除逐项动作
          </button>
        </div>
      ))}
      <button
        onClick={() =>
          save([
            ...actions,
            { type: "core.report", args: { message: "处理目标" } },
          ])
        }
      >
        <Plus />
        添加逐项动作
      </button>
    </section>
  );
}
type PartProps = {
  nested?: boolean;
  trigger?: boolean;
  ctx: RuleContext;
  part: Part;
  kind: "action" | "event" | "condition" | "query";
  label: string;
  set: (v: Part) => void;
};
export function PartFields({
  ctx,
  part,
  kind,
  label,
  set,
  nested,
  trigger,
}: PartProps) {
  const domain = ctx.domain === "game" ? "game" : "scene";
  const choices = availableBehaviors(ctx).filter(
    (d) =>
      d.kind === kind &&
      (!nested ||
        !["core.each", "core.enterScene", "core.finish"].includes(d.type)) &&
      (!trigger ||
        !["core.command", "core.timer", "core.settled", "core.batch"].includes(
          d.type,
        )),
  );
  const selected = choices.find((d) => d.type === part.type);
  const def =
    selected ??
    ctx.snap
      .describe()
      .definitions.find((d) => d.kind === kind && d.type === part.type);
  const fields = def?.fields ?? {};
  const args = part.args;
  const timer = part.type === "core.schedule" || part.type === "core.cancel";
  const hidden = (key: string) =>
    (timer && key === "subject" && args.scope === "game") ||
    (key === "scope" &&
      args.scope === domain &&
      (part.type === "core.timer" || (timer && domain === "game"))) ||
    (part.type === "core.schedule" && ["trigger", "times"].includes(key));
  function change(key: string, value?: Value) {
    const next = { ...args };
    if (value === undefined) delete next[key];
    else next[key] = value;
    if (timer && key === "scope") {
      if (value === "game") delete next.subject;
      else next.subject ??= "self";
    }
    set({ ...part, args: next });
  }
  return (
    <div className="gs-stack">
      <label className="gs-field">
        {label}
        <select
          aria-label={label}
          value={part.type}
          onChange={(e) =>
            set(
              buildPart(
                ctx,
                choices.find((d) => d.type === e.target.value)!,
              ),
            )
          }
        >
          {!selected && (
            <option value={part.type} disabled>
              {def?.label ?? part.type} · 当前不可用
            </option>
          )}
          {choices.map((d) => (
            <option key={d.type} value={d.type}>
              {buttonText(d)}
            </option>
          ))}
        </select>
      </label>
      {!selected && (
        <small role="alert">
          当前规则无法使用此行为，请更换行为或调整规则归属。
        </small>
      )}
      {Object.entries(args)
        .filter(([key]) => !hidden(key))
        .map(([key, value]) => {
          if (
            part.type === "core.each" &&
            key === "actions" &&
            Array.isArray(value)
          )
            return (
              <EachFields
                key={key}
                ctx={ctx}
                actions={value as Part[]}
                save={(v) => change(key, v)}
              />
            );
          const f = fields[key] ?? { kind: "object", label: key };
          return (
            <div key={part.type + key} className="gs-value-line">
              <Argument
                ctx={ctx}
                f={f}
                value={value}
                set={(v) => change(key, v)}
              />
              {!f.required && (
                <button
                  className="gs-icon"
                  aria-label={"去掉" + f.label}
                  title={"去掉" + f.label}
                  onClick={() => change(key)}
                >
                  <Minus />
                </button>
              )}
            </div>
          );
        })}
      {part.type === "core.schedule" && (
        <ScheduleFields
          ctx={ctx}
          args={args}
          set={(next) => set({ ...part, args: next })}
        />
      )}
      <div className="gs-button-row">
        {Object.entries(fields)
          .filter(([key]) => !hidden(key) && !Object.hasOwn(args, key))
          .map(([k, f]) => (
            <button key={k} onClick={() => change(k, initial(ctx, f))}>
              <Plus />
              {f.label}
            </button>
          ))}
      </div>
    </div>
  );
}
