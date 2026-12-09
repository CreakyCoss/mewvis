import { useCallback, useEffect, useState } from "react";
import {
  parseDesignDocument,
  type BoardDesignDocument,
} from "../game-design/document";
import {
  advanceBoardSession,
  chooseBoard,
  newBoardSession,
  observeBoard,
  type BoardCommand,
} from "../game-design/gameplays/board-economy";
import { GamePlayer } from "./GamePlayer";
import { BoardReplayControls } from "./scenes/board-economy/Replay";
import { useBoardPresentation } from "./scenes/board-economy/use-board-presentation";

export function TemporaryBoard({
  document,
  seed,
  restart,
  exit,
  perform,
}: {
  document: BoardDesignDocument;
  seed: number;
  restart(): void;
  exit(): void;
  perform(action: () => void): void;
}) {
  const [session, setSession] = useState(() =>
    newBoardSession(parseDesignDocument(document).model, seed),
  );
  const [automatic, setAutomatic] = useState(true);
  const [cursor, setCursor] = useState(-1);
  const { frame, running, play, cancel } = useBoardPresentation(
    cursor < 0,
    session.id,
  );
  const { model, final } = session;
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
      <GamePlayer
        gameplayId="board-economy"
        session={session}
        cursor={cursor}
        motion={frame}
        skipMotion={cancel}
        busy={false}
        readOnly={cursor >= 0}
        automatic={automatic}
        setAutomatic={setAutomatic}
        execute={(command) => perform(() => commit(command, "manual"))}
        autoStep={autoStep}
        newGame={restart}
        newGameDisabled={false}
        newGameDisabledReason=""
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
