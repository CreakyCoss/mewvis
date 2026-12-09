import type { DoudizhuModel } from "../../../../game-design/gameplays/doudizhu/model";
import { HeroesEditor as SharedEditor } from "../../shared/heroes/Editor";
export function HeroesEditor({
  model,
  update,
}: {
  model: DoudizhuModel;
  update(change: (model: DoudizhuModel) => void): void;
}) {
  return (
    <SharedEditor
      config={model.extensions.heroes}
      update={(change) => update((m) => change(m.extensions.heroes!))}
    />
  );
}
