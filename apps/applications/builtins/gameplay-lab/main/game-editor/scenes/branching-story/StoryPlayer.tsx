import { useMemo } from "react";
import {
  storyState,
  type StoryRecord,
} from "../../../game-design/gameplays/branching-story/records";
import { StoryReader } from "./StoryReader";

export interface StoryPlayerProps {
  record: StoryRecord;
  cursor?: number;
  busy?: boolean;
  back?(): void;
  setCursor?(cursor: number): void;
  decide(id: string): void;
}

export function StoryPlayer({
  record,
  cursor = -1,
  busy = false,
  setCursor,
  back,
  decide,
}: StoryPlayerProps) {
  const replaying = cursor >= 0 && cursor < record.decisions.length;
  const state = useMemo(
    () => (replaying ? storyState(record, cursor) : record.final),
    [record, cursor, replaying],
  );
  return (
    <StoryReader
      model={record.model}
      state={state}
      readOnly={busy || replaying}
      decide={decide}
      context={
        setCursor ? (
          <>
            条件分支叙事 · v{record.simulator.version} · 独立剧情快照
            {replaying ? " · 回放中" : ""}
          </>
        ) : (
          record.model.name
        )
      }
      navigation={
        back && (
          <button className="button" onClick={back}>
            返回剧情设计
          </button>
        )
      }
      replayControls={
        setCursor && (
          <>
            <label className="form-field">
              回放步骤 · {state.steps} / {record.decisions.length}
              <input
                aria-label="回放步骤"
                type="range"
                min={0}
                max={record.decisions.length}
                value={replaying ? cursor : record.decisions.length}
                onChange={(e) => setCursor(Number(e.target.value))}
              />
            </label>
            {replaying && (
              <button className="button" onClick={() => setCursor(-1)}>
                返回最新状态
              </button>
            )}
          </>
        )
      }
    />
  );
}
