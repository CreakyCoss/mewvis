import { useState } from "react";
import { sameJson } from "../../game-design/shared/json";
import { copy } from "../../game-design/shared/utils";

export type UpdateModel<Model> = (change: (draft: Model) => void) => void;
const historyLimit = 60;

export function useEditHistory<Model extends object>(
  model: Model,
  update: UpdateModel<Model>,
) {
  const [past, setPast] = useState<Model[]>([]);
  const [future, setFuture] = useState<Model[]>([]);

  function apply(next: Model) {
    update((draft) => Object.assign(draft, copy(next)));
  }

  function edit(change: (draft: Model) => void) {
    const next = copy(model);
    change(next);
    if (sameJson(next, model)) return;
    setPast((snapshots) => [...snapshots, model].slice(-historyLimit));
    setFuture([]);
    apply(next);
  }

  function undo() {
    const previous = past.at(-1);
    if (!previous) return;
    setPast(past.slice(0, -1));
    setFuture([model, ...future]);
    apply(previous);
  }

  function redo() {
    const next = future[0];
    if (!next) return;
    setFuture(future.slice(1));
    setPast([...past, model]);
    apply(next);
  }

  return {
    edit,
    undo,
    redo,
    canUndo: past.length > 0,
    canRedo: future.length > 0,
  };
}
