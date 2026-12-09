import { Flag } from "lucide-react";
import type { ReactNode } from "react";
import {
  conditionPass,
  type StoryState,
} from "../../../game-design/gameplays/branching-story/engine";
import type { NarrativeModel } from "../../../game-design/gameplays/branching-story/model";
import { operations } from "../../tools/story/components/labels";

export function StoryReader({
  model,
  state,
  readOnly = false,
  decide,
  context,
  navigation,
  replayControls,
}: {
  model: NarrativeModel;
  state: StoryState;
  readOnly?: boolean;
  decide(id: string): void;
  context?: ReactNode;
  navigation?: ReactNode;
  replayControls?: ReactNode;
}) {
  const currentNode = model.nodes.find((node) => node.id === state.node);
  if (!currentNode) return null;
  return (
    <section className="page-content story-play">
      <div className="page-heading">
        <div>
          {context && <p>{context}</p>}
          <h1>{currentNode.title}</h1>
        </div>
        {navigation}
      </div>
      <section className="settings-section story-reader">
        <p className="story-speaker">
          {model.characters.find((c) => c.id === currentNode.speaker)?.name ??
            "旁白"}
        </p>
        <div className="story-prose">{currentNode.text}</div>
        {state.outcome === "ending" ? (
          <p className="readiness-success" role="status">
            <Flag size={18} />
            已到达结局 · {currentNode.title}
          </p>
        ) : state.outcome === "blocked" ? (
          <p className="form-error" role="status">
            当前没有满足条件的选项。请检查条件是否造成死路。
          </p>
        ) : state.outcome === "budget" ? (
          <p className="hint" role="status">
            已达到 200 次选择的运行上限。
          </p>
        ) : null}
        {currentNode.choices.map((c) => {
          const failures = c.conditions.filter(
            (x) => !conditionPass(x, state.values),
          );
          return (
            <button
              className="story-play-choice"
              key={c.id}
              disabled={
                readOnly || state.outcome !== "playing" || !!failures.length
              }
              onClick={() => decide(c.id)}
            >
              <strong>{c.label}</strong>
              {!!failures.length && (
                <small>
                  条件不满足：
                  {failures
                    .map(
                      (x) =>
                        `${model.variables.find((v) => v.id === x.variable)?.name} ${operations[x.op]} ${String(x.value)}`,
                    )
                    .join("；")}
                </small>
              )}
            </button>
          );
        })}
      </section>
      <section className="settings-section">
        <h2>{replayControls ? "当前状态与回放" : "当前状态"}</h2>
        {!model.variables.length ? (
          <p className="hint">本方案没有状态变量。</p>
        ) : (
          <dl className="story-state-values">
            {model.variables.map((v) => (
              <div key={v.id}>
                <dt>{v.name}</dt>
                <dd>{String(state.values[v.id])}</dd>
              </div>
            ))}
          </dl>
        )}
        {replayControls}
        <ol className="story-events">
          {state.events.map((e, i) => (
            <li key={i}>
              <strong>
                {
                  model.nodes
                    .flatMap((n) => n.choices)
                    .find((c) => c.id === e.choice)?.label
                }
              </strong>
              <p>
                {model.nodes.find((n) => n.id === e.from)?.title} →{" "}
                {model.nodes.find((n) => n.id === e.to)?.title}
              </p>
              {e.changes.map((change, j) => (
                <p key={j}>{change}</p>
              ))}
            </li>
          ))}
        </ol>
      </section>
    </section>
  );
}
