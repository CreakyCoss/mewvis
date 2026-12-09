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
import { resourceSimulator } from "../../game-design/gameplays/resource-development";
import { ResourceTable } from "./resource-development";
import { choose } from "../../game-design/shared/turns/engine";
import type { NumericModel } from "../../game-design/shared/turns/model";
import {
  advanceSimulatedRun,
  createSimulatedRun,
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
