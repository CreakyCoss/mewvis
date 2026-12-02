import { useMemo } from "react";
import { storyState, type StoryRecord } from "../records";
import { StoryReader } from "./StoryReader";

export function PlayView({
  record,
  cursor,
  busy,
  setCursor,
  back,
  decide,
}: {
  record: StoryRecord;
  cursor: number;
  busy: boolean;
  back(): void;
  setCursor(cursor: number): void;
  decide(id: string): void;
}) {
  const state = useMemo(
    () => storyState(record, cursor < 0 ? record.decisions.length : cursor),
    [record, cursor],
  );
  const replaying = cursor >= 0 && cursor < record.decisions.length;
  return (
    <StoryReader
      model={record.model}
      state={state}
      readOnly={busy || replaying}
      decide={decide}
      context={
        <>
          条件分支叙事 · v{record.simulator.version} · 独立剧情快照
          {replaying ? " · 回放中" : ""}
        </>
      }
      navigation={
        <button className="button" onClick={back}>
          返回剧情设计
        </button>
      }
      replayControls={
        <>
          <label className="form-field">
            回放步骤 · {state.steps} / {record.decisions.length}
            <input
              aria-label="回放步骤"
              type="range"
              min={0}
              max={record.decisions.length}
              value={cursor < 0 ? record.decisions.length : cursor}
              onChange={(e) => setCursor(Number(e.target.value))}
            />
          </label>
          {replaying && (
            <button className="button" onClick={() => setCursor(-1)}>
              返回最新状态
            </button>
          )}
        </>
      }
    />
  );
}
