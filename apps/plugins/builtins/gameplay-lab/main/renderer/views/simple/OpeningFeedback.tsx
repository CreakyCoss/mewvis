import { CheckCircle2, Lightbulb } from "lucide-react";
import { useState } from "react";
import {
  isObject,
  type Command,
  type Predicate,
  type Projection,
} from "../../../editor/protocol";
import type { EditHost, EditSnapshot } from "../../contracts";
import { feedback, useFinishAll } from "../shared/Input";
import type { FieldGroup, linkedRules } from "./groups";

// Suggest a bound only for a direct, mandatory comparison with a visible
// value. The actual command availability always comes from the engine.
function shortfall(
  p: Predicate,
  group: FieldGroup,
  c: Command,
  opening: Projection,
):
  | {
      message: string;
      label?: string;
      command?: () => Parameters<EditHost["submit"]>[1];
    }
  | undefined {
  if ("all" in p) {
    for (const item of p.all) {
      const found = shortfall(item, group, c, opening);
      if (found) return found;
    }
    return;
  }
  if (!("type" in p) || p.type !== "core.compare" || p.args.op !== "gte")
    return;
  const { left, right } = p.args;
  if (
    !isObject(left) ||
    left.ref !== "attr" ||
    typeof left.id !== "string" ||
    !isObject(right) ||
    right.ref !== "param"
  )
    return;
  const subject =
    left.of === "self"
      ? c.input.owner.id
      : isObject(left.of) && left.of.ref === "node"
        ? left.of.id
        : undefined;
  const available = opening.entities.find((a) => a.id === subject)?.attrs[
    left.id
  ];
  const field = group.fields.find(
    (f) =>
      f.target.kind === "param" &&
      f.target.id === right.id &&
      f.target.sceneId ===
        (right.scope === "game" ? undefined : c.input.sceneId),
  );
  if (
    typeof available !== "number" ||
    typeof field?.value !== "number" ||
    field.value <= available
  )
    return;
  const { command, def, value } = field;
  const message =
    (opening.labels[left.id] ?? left.id) +
    "还差 " +
    Number((value - available).toPrecision(12)) +
    "，开局有 " +
    available +
    "，需要 " +
    value +
    "。";
  const fits =
    command &&
    def &&
    available >= (def.min ?? -Infinity) &&
    available <= (def.max ?? Infinity) &&
    (def.type === "number" ||
      (def.type === "integer" && Number.isInteger(available)));
  return fits
    ? {
        message,
        label: field.label + "调至 " + available,
        command: () => command(available),
      }
    : { message };
}

type Props = {
  snap: EditSnapshot;
  host: EditHost;
  group: FieldGroup;
  first: boolean;
  links: ReturnType<typeof linkedRules>;
  trial?: () => void;
};
export function OpeningFeedback({
  snap,
  host,
  group,
  first,
  links,
  trial,
}: Props) {
  const settle = useFinishAll();
  const [error, warn] = useState("");
  const opening = snap.opening?.();
  if (!opening) return null;
  const { projection, commands } = opening;
  const related = commands.flatMap((c) => {
    const { ruleId, sceneId, prototypeId } = c.input;
    const match = links.find(
      (l) =>
        l.rule.id === ruleId &&
        l.target.prototypeId === prototypeId &&
        (prototypeId || l.target.sceneId === sceneId),
    );
    return match ? [{ command: c, when: match.rule.when }] : [];
  });
  if (!related.length && !first) return null;
  const enabled = commands.filter((c) => !c.disabled);
  const warning = related.length
    ? related.some((r) => r.command.disabled)
    : !enabled.length;
  return (
    <section className="gs-probe" aria-label="开局反馈" data-caution={warning}>
      <div className="gs-between">
        <h3>
          {warning ? <Lightbulb /> : <CheckCircle2 />}
          {related.length
            ? "开局试算"
            : projection.result
              ? "开局即结束"
              : "开局可选 " + enabled.length + " 项操作"}
        </h3>
        {trial && <button onClick={trial}>详细试算</button>}
      </div>
      {!related.length && (
        <p>
          {projection.result?.message ??
            (enabled.length
              ? enabled
                  .slice(0, 3)
                  .map((c) => c.label)
                  .join("、") + (enabled.length > 3 ? " 等" : "")
              : "开局没有可直接执行的操作。")}
        </p>
      )}
      {related.slice(0, 3).map(({ command, when }, i) => {
        const fix =
          command.disabled && when
            ? shortfall(when, group, command, projection)
            : undefined;
        const after = opening.inspect(command);
        const effect = after?.message
          ? [after.changes[0], after.message].filter(Boolean).join(" · ")
          : after?.changes.join(" · ");
        return (
          <div key={i}>
            <strong>
              {command.label}
              {after?.sampled ? " · 随机示例" : ""}
            </strong>
            <p>
              {fix?.message ??
                command.disabled ??
                after?.fault ??
                (command.manual ? "需要选择目标" : effect || "开局可用")}
            </p>
            {fix?.command && !snap.readOnly && (
              <button
                onClick={() => {
                  if (settle() && fix.command)
                    warn(feedback(host.submit(snap.stamp, fix.command())));
                }}
              >
                {fix.label}
              </button>
            )}
          </div>
        );
      })}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
