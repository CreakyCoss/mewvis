import { useState } from "react";
import {
  parseDesignDocument,
  type ResourceDesignDocument,
} from "../../../game-design/document";
import { resourceSimulator } from "../../../game-design/gameplays/resource-development";
import { choose } from "../../../game-design/shared/turns/engine";
import {
  advanceSimulatedRun,
  createSimulatedRun,
} from "../../../game-design/shared/turns/simulation";
import { GamePlayer } from "../../GamePlayer";

export function TemporaryResource({
  document,
  seed,
  perform,
}: {
  document: ResourceDesignDocument;
  seed: number;
  perform(action: () => void): void;
}) {
  const [run, setRun] = useState(() =>
    createSimulatedRun(
      resourceSimulator.ref,
      parseDesignDocument(document).model,
      seed,
    ),
  );
  return (
    <GamePlayer
      gameplayId="resource-development"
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
