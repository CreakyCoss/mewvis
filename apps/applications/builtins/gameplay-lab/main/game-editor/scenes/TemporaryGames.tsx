import { useCallback, useEffect, useState } from "react";
import {
  advanceDoudizhu,
  chooseDoudizhu,
  type DoudizhuModel,
  observeDoudizhu,
  startDoudizhu,
  type DoudizhuCommand,
} from "../../game-design/gameplays/doudizhu";
import { ComposedDoudizhuTable } from "./doudizhu";
import { cardScoringSimulator } from "../../game-design/gameplays/card-scoring";
import { ComposedCardTable } from "./card-scoring";
import { resourceSimulator } from "../../game-design/gameplays/resource-development";
import { ResourceTable } from "./resource-development";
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

export interface GameProps<Model> {
  create(): Model;
  seed: number;
  restart(): void;
  exit(): void;
  perform(action: () => void): void;
}

export function DoudizhuGame({
  create,
  seed,
  restart,
  perform,
}: GameProps<DoudizhuModel>) {
  const [model] = useState(create);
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

export function CardScoringGame({
  create,
  seed,
  restart,
  perform,
}: GameProps<CardModel>) {
  const [run, setRun] = useState(() =>
    createSimulatedRun(cardScoringSimulator.ref, create(), seed),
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

export function ResourceGame({
  create,
  seed,
  perform,
}: GameProps<NumericModel>) {
  const [run, setRun] = useState(() =>
    createSimulatedRun(resourceSimulator.ref, create(), seed),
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
