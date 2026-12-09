import { useMemo, type ComponentProps } from "react";
import {
  boardTimeline,
  type BoardSession,
} from "../game-design/gameplays/board-economy";
import {
  StoryPlayer,
  type StoryPlayerProps,
} from "./scenes/branching-story/StoryPlayer";
import { ResourceTable } from "./scenes/resource-development";
import { ComposedCardTable } from "./scenes/card-scoring/composition";
import { BoardTable } from "./scenes/board-economy/BoardTable";
import { boardResultSummary } from "./scenes/board-economy/result";
import "./scenes/board-economy/table.css";
import "./scenes/board-economy/result.css";

type SceneControls = Omit<
  ComponentProps<typeof BoardTable>,
  "model" | "state" | "result" | "recentEvents"
>;

type BoardPlayerProps = SceneControls & {
  session: BoardSession;
  cursor?: number;
};

type GamePlayerProps =
  | ({ gameplayId: "board-economy" } & BoardPlayerProps)
  | ({ gameplayId: "branching-story" } & StoryPlayerProps)
  | ({ gameplayId: "card-scoring" } & ComponentProps<typeof ComposedCardTable>)
  | ({ gameplayId: "resource-development" } & ComponentProps<
      typeof ResourceTable
    >);

export function GamePlayer(props: GamePlayerProps) {
  switch (props.gameplayId) {
    case "board-economy":
      return <BoardPlayer {...props} />;
    case "branching-story":
      return <StoryPlayer {...props} />;
    case "card-scoring":
      return <ComposedCardTable {...props} />;
    case "resource-development":
      return <ResourceTable {...props} />;
  }
}

function BoardPlayer({ session, cursor = -1, ...controls }: BoardPlayerProps) {
  const timeline = useMemo(() => boardTimeline(session), [session]);
  const step = cursor < 0 ? timeline.length - 1 : cursor;
  const state = timeline[step];
  const visible =
    controls.motion && controls.motion.phase !== "settle" ? step : step + 1;
  const recentEvents = timeline
    .slice(0, visible)
    .flatMap(({ events }, index) =>
      events.map(({ text }) => ({ step: index, text })),
    )
    .slice(-3)
    .reverse();

  return (
    <BoardTable
      {...controls}
      model={session.model}
      state={controls.motion?.state ?? state}
      recentEvents={recentEvents}
      result={boardResultSummary(session, state, timeline[step - 1])}
    />
  );
}
