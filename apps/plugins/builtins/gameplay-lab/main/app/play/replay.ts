import {
  equal,
  type Editor,
  type Identity,
  type Run,
  type Trace,
} from "../../editor";
import type { Content } from "../projects/project";
import { createRunSession, type RunSession } from "./run-session";

function semanticId(run: Run, handle: Identity) {
  const e = run.scenes
    .find((s) => s.id === run.sceneId)
    ?.entities.find((e) => e.id === handle.id);
  if (!e) throw Error("找不到原操作对象");
  return handle.kind === "node"
    ? ["node", e.id, e.type]
    : ["instance", e.prototypeId, e.origin];
}
function draws(records: Trace[]) {
  return records.flatMap((r) =>
    r.draws.map((draw) => ({ ...draw, tick: r.tick })),
  );
}
export type Comparison = {
  step: number;
  label: string;
  before: Trace[];
  after: Trace[];
  entry: ReturnType<RunSession["history"]>[number];
};
export function replay(editor: Editor, source: Content, baseline: RunSession) {
  const session = createRunSession(editor, source, baseline.seed);
  const comparison: Comparison[] = [];
  let step = 0;
  function stop(reason: string) {
    return { session, comparison, blocked: { step, reason } };
  }
  if (!equal(draws(baseline.initial.records), draws(session.initial.records)))
    return stop("开局抽样发生变化");
  for (const old of baseline.history()) {
    if (old.input) step++;
    const now = session.current(),
      rollback = session.checkpoint();
    if (now.result) return stop("当前版本已提前结束");
    if (old.input) {
      const prior = old.input;
      if (
        prior.sceneId !== now.sceneId ||
        prior.generation !== session.read().projection.generation
      )
        return stop("场景或代次发生变化");
      const commands = session
        .read()
        .commands.filter(
          ({ input }) =>
            input.ruleId === prior.ruleId &&
            input.prototypeId === prior.prototypeId &&
            equal(
              semanticId(now, input.owner),
              semanticId(old.before, prior.owner),
            ),
        );
      if (commands.length !== 1)
        return stop("找不到唯一对应的操作 · " + old.label);
      const { input, disabled } = commands[0];
      if (disabled) return stop(commands[0].label + " · " + disabled);
      const options = session.options(input);
      if (
        !old.candidates ||
        options.mode !== old.candidates.mode ||
        options.min !== old.candidates.min ||
        options.max !== old.candidates.max
      )
        return stop("目标选取方式或数量已变化");
      const { candidates } = options;
      if (
        !equal(
          candidates.map((h) => semanticId(now, h)),
          old.candidates?.candidates.map((h) => semanticId(old.before, h)),
        )
      )
        return stop("候选目标或顺序已变化");
      const targets = prior.targets?.map((t) =>
        candidates.find((h) =>
          equal(semanticId(now, h), semanticId(old.before, t)),
        )!,
      );
      if (targets?.some((t) => !t)) return stop("所选对象不再可用");
      const result = session.send({
        ...input,
        ...(targets ? { targets } : {}),
      });
      if (result.status !== "played")
        return stop(result.reason ?? "操作无法重放");
    } else if (session.advance(old.ticks, true) !== old.ticks) {
      rollback();
      return stop("推进时间发生变化");
    }
    const after = session.history().at(-1)!.records;
    if (!equal(draws(old.records), draws(after))) {
      rollback();
      return stop("抽样来源、范围或次数已变化");
    }
    comparison.push({
      step,
      label: old.label,
      before: old.records,
      after,
      entry: session.history().at(-1)!,
    });
  }
  return { session, comparison, blocked: undefined };
}
export type ReplayResult = ReturnType<typeof replay>;
export function stopMessage(blocked: NonNullable<ReplayResult["blocked"]>) {
  return (
    (blocked.step ? "第 " + blocked.step + " 步停止" : "开局停止") +
    " · " +
    blocked.reason
  );
}
