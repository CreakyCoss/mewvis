import { useState } from "react";
import {
  parseDesignDocument,
  type CardDesignDocument,
} from "../../../game-design/document";
import { cardScoringSimulator } from "../../../game-design/gameplays/card-scoring";
import { selectionForAction } from "../../../game-design/shared/cards/selection";
import {
  choose,
  current,
  type Choice,
} from "../../../game-design/shared/turns/engine";
import {
  advanceSimulatedRun,
  chooseSimulatedModule,
  createSimulatedRun,
  prepareDecisionRun,
} from "../../../game-design/shared/turns/simulation";
import { GamePlayer } from "../../GamePlayer";

export function TemporaryCard({
  document,
  seed,
  restart,
  perform,
}: {
  document: CardDesignDocument;
  seed: number;
  restart(): void;
  perform(action: () => void): void;
}) {
  const [run, setRun] = useState(() =>
    createSimulatedRun(
      cardScoringSimulator.ref,
      parseDesignDocument(document).model,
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
    <GamePlayer
      gameplayId="card-scoring"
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
