import type { CardModel } from "../../../../game-design/shared/cards/model";
import { instanceLabel } from "../../../../game-design/shared/cards/collections";
import type {
  ModulePresentation,
  ModulePlayProps,
  ModuleEditorProps,
} from "../../../tools/composition/slots";
import { HeroesEditor } from "../../shared/heroes/Editor";
import { HeroesPanel } from "../../shared/heroes/Panel";
import type { HeroesConfig } from "../../../../game-design/shared/composition/modules/heroes/model";
import type {
  CardScoringCommand,
  CardScoringView,
} from "../../../../game-design/gameplays/card-scoring/composition/contracts";
import {
  cardHeroesConfig,
  cardHeroesWindow,
} from "../../../../game-design/gameplays/card-scoring/extensions/heroes/module";
function Editor({ model, update }: ModuleEditorProps<CardModel>) {
  return (
    <HeroesEditor
      config={cardHeroesConfig(model)}
      update={(change) =>
        update((m) => change(m.extensions!.heroes as HeroesConfig))
      }
    />
  );
}
function Panel(
  props: ModulePlayProps<CardModel, CardScoringCommand, CardScoringView>,
) {
  return (
    <HeroesPanel
      {...props}
      config={cardHeroesConfig(props.model)}
      view={cardHeroesWindow(props.view)}
      unavailableReason="本局已结束"
      formatCard={instanceLabel}
    />
  );
}
function Seat({
  model,
  view,
  seat,
}: ModulePlayProps<CardModel, CardScoringCommand, CardScoringView>) {
  const config = cardHeroesConfig(model);
  if (!config || !view.heroes || seat === undefined) return null;
  return (
    <small className="ability-opponent-hero">
      {config.seats[seat].name} · 技能剩余{" "}
      {config.seats[seat].skill.uses - view.heroes.used[seat]} 次
    </small>
  );
}
export const cardHeroesPresentation: ModulePresentation<
  CardModel,
  CardScoringCommand,
  CardScoringView
> = {
  id: "heroes",
  Editor,
  slots: { "before-hand": Panel, opponent: Seat },
};
