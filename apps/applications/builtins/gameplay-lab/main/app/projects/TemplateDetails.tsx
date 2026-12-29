import { useState } from "react";
import {
  ArrowLeft,
  Check,
  ChevronRight,
  ChevronUp,
  Clock4,
  Flag,
  Lightbulb,
  Minus,
  PencilLine,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  TriangleAlert,
} from "lucide-react";
import type { InputValues, TemplateManifest } from "../../templates/contracts";
import { TemplateInput } from "./TemplateInputs";
import { TemplatePoster } from "./Poster";
import { opening, valuesFor, versions, type Selection } from "./openings";
import { Dialog } from "../ui/Dialog";
import type { Creation } from "./creation";
import { message } from "../host/files";

function Tuning({
  item,
  values,
  reference,
  update,
}: {
  item: TemplateManifest;
  values: InputValues;
  reference: InputValues;
  update: (v: InputValues) => void;
}) {
  return (
    <div className="gs-adjustments">
      {item.inputs.map((f) => {
        if (f.type !== "integer")
          return (
            <TemplateInput key={f.id} field={f} values={values} set={update} />
          );
        const v = values[f.id];
        const min = f.min ?? Number.MIN_SAFE_INTEGER,
          max = f.max ?? Number.MAX_SAFE_INTEGER;
        const valid =
          typeof v === "number" &&
          Number.isSafeInteger(v) &&
          v >= min &&
          v <= max;
        const set = (value: string | number) =>
          update({ ...values, [f.id]: value });
        const step = (n: number) =>
          set(
            Math.max(
              min,
              Math.min(
                max,
                Math.round(Number(v === "" ? reference[f.id] : v)) + n,
              ),
            ),
          );
        return (
          <div className="gs-adjustment" key={f.id}>
            <div className="gs-between">
              <span>{f.label}</span>
              <small>原值 {String(reference[f.id])}</small>
            </div>
            <div className="gs-number-control">
              <button
                disabled={valid && v === min}
                aria-label={"减少" + f.label}
                onClick={() => step(-1)}
              >
                <Minus />
              </button>
              <input
                type="number"
                value={String(v)}
                aria-label={f.label}
                min={f.min}
                max={f.max}
                step="1"
                required
                aria-invalid={!valid}
                onChange={(e) =>
                  set(e.target.value === "" ? "" : e.target.valueAsNumber)
                }
              />
              <button
                disabled={valid && v === max}
                aria-label={"增加" + f.label}
                onClick={() => step(1)}
              >
                <Plus />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function TemplateDetails({
  item,
  choice,
  update,
  back,
  launch,
  busy,
  creation,
  resumeKey,
}: {
  item: TemplateManifest;
  choice: Selection;
  update: (choice: Selection) => void;
  back: () => void;
  launch: (play: boolean) => void;
  busy: boolean;
  creation: Creation;
  resumeKey?: string;
}) {
  const [help, show] = useState(false);
  const [tuning, tune] = useState(false);
  const [invalid, draft] = useState<InputValues>();
  const [error, warn] = useState("");
  const list = versions(item),
    base = list[choice.index],
    option = opening(item, choice);
  const initial = valuesFor(item, choice.index);
  const reference = choice.custom || tuning ? initial : valuesFor(item, 0);
  const values = invalid ?? option.inputs;
  const changed = item.inputs.some((f) => values[f.id] !== reference[f.id]);
  const hint = choice.custom
    ? creation.openingAdvice?.(item.id, option.inputs)
    : { message: base.hint };
  function change(next: InputValues) {
    try {
      creation.openingAdvice?.(item.id, next);
      const custom = item.inputs.some((f) => next[f.id] !== initial[f.id])
        ? next
        : undefined;
      draft(undefined);
      warn("");
      update({
        index: choice.index,
        custom,
        previous: custom ?? choice.previous,
      });
    } catch (e) {
      draft(next);
      warn(message(e));
    }
  }
  function reset() {
    draft(undefined);
    warn("");
    update({ index: choice.index, previous: choice.custom ?? choice.previous });
  }
  return (
    <section className="gs-details">
      <div className="gs-key">
        <TemplatePoster item={item} />
        <button
          className="gs-retreat"
          aria-label="返回探索"
          onClick={back}
          disabled={busy}
        >
          <ArrowLeft />
        </button>
        <div className="gs-key-copy">
          <span className="gs-kicker">
            {item.guide?.tagline ?? item.tags.join(" · ")}
          </span>
          <h1>{item.title}</h1>
          <p>{item.summary}</p>
          <button className="gs-more" onClick={() => show(true)}>
            玩法与可编辑内容
            <ChevronRight />
          </button>
        </div>
      </div>
      <div className="gs-versions">
        <div className="gs-between gs-version-head">
          <h2>{tuning ? "自定义开局" : "玩法版本"}</h2>
          <div className="gs-actions">
            {tuning ? (
              <button onClick={reset}>
                <RotateCcw />
                恢复原值
              </button>
            ) : (
              choice.previous &&
              !choice.custom && (
                <button onClick={() => change(choice.previous!)}>
                  <RotateCcw />
                  上次自定义
                </button>
              )
            )}
            {!!item.inputs.length && (
              <button
                aria-expanded={tuning}
                onClick={() => {
                  draft(undefined);
                  warn("");
                  tune(!tuning);
                }}
              >
                {tuning ? <ChevronUp /> : <SlidersHorizontal />}
                {tuning
                  ? "收起设置"
                  : choice.custom
                    ? "调整自定义开局"
                    : "自定义开局"}
              </button>
            )}
          </div>
        </div>
        {tuning ? (
          <>
            <small>基于「{base.title}」</small>
            <Tuning
              item={item}
              values={values}
              reference={initial}
              update={change}
            />
          </>
        ) : (
          <div className="gs-choices" role="group" aria-label="选择玩法版本">
            {list.map((v, i) => {
              const active = !choice.custom && i === choice.index;
              const Symbol = [Sparkles, Clock4, Flag][i] ?? Flag;
              return (
                <button
                  key={v.id}
                  aria-pressed={active}
                  aria-label={v.title}
                  disabled={busy}
                  onClick={() =>
                    update({
                      index: i,
                      previous: choice.custom ?? choice.previous,
                    })
                  }
                >
                  <span className="gs-choice-icon">
                    <Symbol />
                  </span>
                  <span>
                    <strong>{v.title}</strong>
                    <small>{v.summary}</small>
                  </span>
                  <span className="gs-radio">{active && <Check />}</span>
                </button>
              );
            })}
          </div>
        )}
        <div className="gs-opening" aria-live="polite">
          {error ? (
            <p role="alert">{error}</p>
          ) : (
            <>
              {!!item.inputs.length && (
                <div>
                  <small>
                    {choice.custom ? "自定义开局 · " : ""}
                    {changed
                      ? "对比「" +
                        (choice.custom || tuning ? base : list[0]).title +
                        "」"
                      : "开局数值"}
                  </small>
                  <dl>
                    {item.inputs.map((f) => {
                      const val = option.inputs[f.id],
                        old = reference[f.id];
                      const value = (v: typeof val) =>
                        f.choices?.find((c) => c.value === v)?.label ??
                        (typeof v === "boolean"
                          ? v
                            ? "是"
                            : "否"
                          : String(v));
                      return (
                        <div key={f.id}>
                          <dt>{f.label}</dt>
                          <dd>
                            {val !== old && <small>{value(old)} → </small>}
                            <strong>{value(val)}</strong>
                          </dd>
                        </div>
                      );
                    })}
                  </dl>
                </div>
              )}
              {hint?.message && (
                <p
                  className={"gs-advice" + (hint.caution ? " gs-caution" : "")}
                >
                  {hint.caution ? <TriangleAlert /> : <Lightbulb />}
                  {hint.message}
                </p>
              )}
            </>
          )}
        </div>
        <div className="gs-launch">
          <button
            className="gs-primary"
            disabled={busy || !!error}
            onClick={() => launch(true)}
          >
            <Play fill="currentColor" />
            {resumeKey === option.key ? "继续试玩" : "开始试玩"}
          </button>
          <button disabled={busy || !!error} onClick={() => launch(false)}>
            <PencilLine />
            用这个模板
          </button>
        </div>
      </div>
      {help && (
        <Dialog title="玩法与可编辑内容" close={() => show(false)}>
          <h3>{item.title}</h3>
          <ol className="gs-guide">
            {(item.guide?.steps ?? [item.summary]).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
          <strong>创作时还能改什么</strong>
          <p>
            {item.guide?.editable ?? item.inputs.map((f) => f.label).join("、")}
          </p>
          <footer>
            <button className="gs-primary" onClick={() => show(false)}>
              返回玩法版本
            </button>
          </footer>
        </Dialog>
      )}
    </section>
  );
}
