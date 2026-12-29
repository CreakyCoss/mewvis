import type { Editor, EditTarget, Projection, Run, Scalar } from "../../editor";
import type { Content } from "../projects/project";
import { replay, stopMessage, type ReplayResult } from "./replay";
import type { RunSession } from "./run-session";

export type TestRun = {
  session: RunSession;
  original?: RunSession;
  comparison?: ReplayResult;
  checkpoint?: Run;
};
export function retest(
  editor: Editor,
  source: Content,
  prior: TestRun,
): TestRun {
  // Until a player branches, replay the entire original trace, including the
  // first rejected action and the unplayed suffix. Undo can then recover both.
  const original =
    prior.original && prior.checkpoint === prior.session.current()
      ? prior.original
      : prior.session;
  const comparison = replay(editor, source, original);
  const { session } = comparison;
  session.speed(prior.session.read().speed);
  if (
    comparison.blocked ||
    (!prior.comparison?.blocked &&
      prior.session.read().paused &&
      prior.session.plan.game.clock)
  )
    session.pause();
  original.pause();
  if (prior.original && prior.original !== original) prior.original.dispose();
  if (prior.session !== original) prior.session.dispose();
  return { session, original, comparison, checkpoint: session.current() };
}
export function disposeTest(test?: TestRun) {
  test?.session.dispose();
  test?.original?.dispose();
}

export function ruleAt(test: TestRun): EditTarget | undefined {
  const { session, original, comparison, checkpoint } = test;
  const blocked = checkpoint === session.current() && comparison?.blocked;
  const input = blocked
    ? original?.history()[comparison.comparison.length]?.input
    : session.read().latest?.input;
  if (!input) return;
  return input.prototypeId
    ? { kind: "rule", prototypeId: input.prototypeId, id: input.ruleId }
    : { kind: "rule", sceneId: input.sceneId, id: input.ruleId };
}

export function differences(before: Projection, after: Projection) {
  const changes: string[] = [];
  function compare(
    old: Record<string, Scalar>,
    current: Record<string, Scalar>,
  ) {
    for (const [key, v] of Object.entries(current)) {
      if (old[key] !== undefined && old[key] !== v) {
        changes.push(
          (after.labels[key] ?? key) +
            " " +
            String(old[key]) +
            " → " +
            String(v),
        );
      }
    }
  }
  compare(before.globals, after.globals);
  if (before.sceneId === after.sceneId) {
    const nodes = new Map(
      before.entities
        .filter((e) => typeof e.id === "string")
        .map((e) => [e.id, e]),
    );
    for (const actor of after.entities) {
      const prior = nodes.get(actor.id);
      if (prior?.type === actor.type) compare(prior.attrs, actor.attrs);
    }
  }
  return changes.slice(0, 2);
}
export function testFeedback({
  session,
  comparison,
  checkpoint,
  original,
}: TestRun) {
  if (!comparison || !original || session.current() !== checkpoint) return;
  const { blocked } = comparison;
  if (blocked) return stopMessage(blocked);
  const state = session.read();
  const summary =
    state.steps || state.projection.tick
      ? "已复测 " + state.steps + " 步"
      : "已更新开局";
  return [
    summary,
    ...differences(original.read().projection, state.projection),
  ].join(" · ");
}
