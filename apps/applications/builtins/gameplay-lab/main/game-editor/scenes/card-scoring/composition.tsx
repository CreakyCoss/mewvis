import type { CardModel } from "../../../game-design/shared/cards/model";
import type { Choice } from "../../../game-design/shared/turns/engine";
import {
  assembledModuleEditors,
  renderModuleSlot,
} from "../../tools/composition/slots";
import { cardAbilitiesPresentation } from "../../extensions/card-scoring/card-abilities/ui";
import { cardHeroesPresentation } from "../../extensions/card-scoring/heroes/ui";
import { pairRewardPresentation } from "../../extensions/card-scoring/pair-reward/ui";
import { CardTable, type CardTableProps } from "./CardTable";
import { resolveCardScoringComposition } from "../../../game-design/gameplays/card-scoring/composition/catalog";
import {
  cardScoringRunAtStep,
  cardScoringRuntime,
} from "../../../game-design/gameplays/card-scoring/composition/runtime";
export const cardScoringPresentations = [
  pairRewardPresentation,
  cardHeroesPresentation,
  cardAbilitiesPresentation,
] as const;
export const cardScoringModuleEditors = (model: CardModel) =>
  assembledModuleEditors(
    resolveCardScoringComposition(model, true),
    cardScoringPresentations,
  );
export function ComposedCardTable(
  props: Omit<CardTableProps, "slots"> & {
    executeChoice(choice: Choice): void;
  },
) {
  const { run } = props;
  if (run.model.format !== "gameplay-card-v1") return null;
  const model = run.model,
    composition = resolveCardScoringComposition(model);
  const index =
    props.cursor >= 0
      ? Math.min(props.cursor, run.entries.length - 1)
      : run.entries.length - 1;
  const prefix = cardScoringRunAtStep(run, index),
    player = prefix.entries.at(-1)!.state.actor;
  const view = cardScoringRuntime.observe(model, prefix, player);
  return (
    <CardTable
      {...props}
      slots={{
        beforeHand: renderModuleSlot(
          composition,
          cardScoringPresentations,
          "before-hand",
          {
            model,
            view,
            busy: props.busy,
            readOnly: props.readOnly || props.cursor >= 0,
            execute: (command) =>
              command.type === "action"
                ? props.executeChoice(command.choice)
                : props.executeChoice({ action: "__module", command }),
          },
        ),
        opponent: (seat) =>
          renderModuleSlot(composition, cardScoringPresentations, "opponent", {
            model,
            view,
            seat,
            busy: props.busy,
            readOnly: props.readOnly || props.cursor >= 0,
            execute: () => {},
          }),
        scoreDetail: (actionId) => {
          const nodes = renderModuleSlot(
            composition,
            cardScoringPresentations,
            "score-detail",
            {
              model,
              view,
              actionId,
              selected: props.cards,
              busy: props.busy,
              readOnly: props.readOnly || props.cursor >= 0,
              execute: (command) => {
                if (command.type === "action")
                  props.execute(command.choice.action);
              },
            },
          );
          return nodes.length ? nodes : null;
        },
      }}
    />
  );
}
