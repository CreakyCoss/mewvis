import { useCallback, useEffect, useMemo, useState } from "react";
import {
  advanceBoardSession,
  boardTimeline,
  chooseBoard,
  createBoardBaseline,
  newBoardSession,
  observeBoard,
  type BoardCommand,
} from "../../game-design/gameplays/board-economy";
import {
  BoardReplayControls,
  BoardTable,
  boardResultSummary,
  useBoardPresentation,
} from "../../game-design/gameplays/board-economy/ui";
import {
  advanceDoudizhu,
  chooseDoudizhu,
  createDoudizhuModel,
  observeDoudizhu,
  startDoudizhu,
  type DoudizhuCommand,
} from "../../game-design/gameplays/doudizhu";
import { ComposedDoudizhuTable } from "../../game-design/gameplays/doudizhu/ui";
import {
  cardScoringExample,
  cardScoringSimulator,
} from "../../game-design/gameplays/card-scoring";
import { ComposedCardTable } from "../../game-design/gameplays/card-scoring/ui";
import {
  resourceDevelopmentExample,
  resourceSimulator,
} from "../../game-design/gameplays/resource-development";
import { ResourceTable } from "../../game-design/gameplays/resource-development/ui";
import {
  startStory,
  advanceStory,
  createStoryBaseline,
} from "../../game-design/gameplays/branching-story";
import { StoryReader } from "../../game-design/gameplays/branching-story/ui";
import type { CardModel } from "../../game-design/shared/cards/model";
import { selectionForAction } from "../../game-design/shared/cards/selection";
import {
  choose,
  current,
  type Choice,
} from "../../game-design/shared/turns/engine";
import type { NumericModel } from "../../game-design/shared/turns/model";
import {
  advanceSimulatedRun,
  chooseSimulatedModule,
  createSimulatedRun,
  prepareDecisionRun,
} from "../../game-design/shared/turns/simulation";

export interface GameProps {
  seed: number;
  restart(): void;
  exit(): void;
  perform(action: () => void): void;
}

export function BoardGame({ seed, restart, exit, perform }: GameProps) {
  const [session, setSession] = useState(() =>
    newBoardSession(createBoardBaseline(), seed),
  );
  const [automatic, setAutomatic] = useState(true);
  const [cursor, setCursor] = useState(-1);
  const { frame, running, play, cancel } = useBoardPresentation(
    cursor < 0,
    session.id,
  );
  const { model, final } = session;
  const timeline = useMemo(() => boardTimeline(session), [session]);
  const step = cursor < 0 ? timeline.length - 1 : cursor;
  const state = timeline[step];
  const lastVisible = frame && frame.phase !== "settle" ? step : step + 1;
  const events = timeline
    .slice(0, lastVisible)
    .flatMap((snapshot, index) =>
      snapshot.events.map((event) => ({ step: index, text: event.text })),
    )
    .slice(-3)
    .reverse();
  const commit = useCallback(
    (command: BoardCommand, driver: "manual" | "basic") => {
      const next = advanceBoardSession(session, command, driver);
      setSession(next);
      play(session, next, command);
    },
    [session, play],
  );
  const autoStep = useCallback(() => {
    if (cursor >= 0 || running || final.outcome) return;
    perform(() =>
      commit(
        chooseBoard(model, observeBoard(model, final, final.actor)),
        "basic",
      ),
    );
  }, [cursor, running, final, model, perform, commit]);

  useEffect(() => {
    if (
      cursor >= 0 ||
      !automatic ||
      running ||
      final.outcome ||
      final.actor !== 1
    )
      return;
    const timer = window.setTimeout(autoStep, 380);
    return () => window.clearTimeout(timer);
  }, [automatic, autoStep, cursor, final, running]);

  return (
    <>
      {cursor >= 0 && (
        <BoardReplayControls
          record={session}
          cursor={cursor}
          setCursor={setCursor}
        />
      )}
      <BoardTable
        model={model}
        state={frame?.state ?? state}
        motion={frame}
        skipMotion={cancel}
        recentEvents={events}
        busy={false}
        readOnly={cursor >= 0}
        automatic={automatic}
        setAutomatic={setAutomatic}
        execute={(command) => perform(() => commit(command, "manual"))}
        autoStep={autoStep}
        newGame={restart}
        newGameDisabled={false}
        newGameDisabledReason=""
        result={boardResultSummary(session, state, timeline[step - 1])}
        replay={() => {
          setAutomatic(false);
          setCursor(0);
        }}
        returnDesign={exit}
        returnLabel="返回玩法"
      />
    </>
  );
}

export function DoudizhuGame({ seed, restart, perform }: GameProps) {
  const [model] = useState(() => createDoudizhuModel("经典斗地主"));
  const [state, setState] = useState(() => startDoudizhu(model, seed));
  const [selected, setSelected] = useState<string[]>([]);
  const view = observeDoudizhu(model, state, 0);
  const execute = useCallback(
    (command: DoudizhuCommand) => {
      perform(() => {
        setState(advanceDoudizhu(model, state, command).state);
        setSelected([]);
      });
    },
    [model, state, perform],
  );

  useEffect(() => {
    if (state.phase === "finished" || state.actor === 0) return;
    const timer = window.setTimeout(() => {
      perform(() => {
        const command = chooseDoudizhu(
          model,
          observeDoudizhu(model, state, state.actor),
        );
        setState(advanceDoudizhu(model, state, command).state);
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [model, state, perform]);

  return (
    <ComposedDoudizhuTable
      model={model}
      view={view}
      selected={selected}
      setSelected={setSelected}
      execute={execute}
      busy={false}
      readOnly={false}
      newGame={restart}
      newGameDisabled={false}
      hint={() =>
        perform(() => {
          const command = chooseDoudizhu(model, view, false);
          setSelected(command.type === "play" ? command.cards : []);
        })
      }
    />
  );
}

export function CardScoringGame({ seed, restart, perform }: GameProps) {
  const [run, setRun] = useState(() =>
    createSimulatedRun(
      cardScoringSimulator.ref,
      cardScoringExample as CardModel,
      seed,
    ),
  );
  const [cards, setCards] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  function advance(choice: Choice) {
    setRun(advanceSimulatedRun(run, choice));
    setCards([]);
  }
  return (
    <ComposedCardTable
      run={run}
      cursor={cursor}
      cards={cards}
      busy={false}
      readOnly={false}
      setCursor={(step) => {
        setCursor(step);
        setCards([]);
      }}
      setCards={setCards}
      execute={(action, automatic) =>
        perform(() =>
          advance(
            automatic
              ? (chooseSimulatedModule(run) ??
                  choose(prepareDecisionRun(run), "goal"))
              : {
                  action,
                  cards: selectionForAction(
                    current(run),
                    run.model.actions.find((item) => item.id === action),
                    cards,
                  ),
                },
          ),
        )
      }
      executeChoice={(choice) => perform(() => advance(choice))}
      newGame={restart}
      newGameDisabled={false}
    />
  );
}

export function ResourceGame({ seed, perform }: GameProps) {
  const [run, setRun] = useState(() =>
    createSimulatedRun(
      resourceSimulator.ref,
      resourceDevelopmentExample as NumericModel,
      seed,
    ),
  );
  return (
    <ResourceTable
      run={run}
      execute={(action) =>
        perform(() => setRun(advanceSimulatedRun(run, { action })))
      }
      autoStep={() =>
        perform(() => setRun(advanceSimulatedRun(run, choose(run, "goal"))))
      }
    />
  );
}

export function StoryGame({ perform }: GameProps) {
  const [model] = useState(createStoryBaseline);
  const [state, setState] = useState(() => startStory(model));
  return (
    <StoryReader
      model={model}
      state={state}
      context={model.name}
      decide={(id) => perform(() => setState(advanceStory(model, state, id)))}
    />
  );
}
