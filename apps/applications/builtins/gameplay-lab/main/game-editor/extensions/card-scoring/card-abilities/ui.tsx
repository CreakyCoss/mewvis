import type { CardModel } from "../../../../game-design/shared/cards/model";
import type { ModulePresentation } from "../../../tools/composition/slots";
import type {
  CardScoringCommand,
  CardScoringView,
} from "../../../../game-design/gameplays/card-scoring/composition/contracts";
import { CardAbilitiesEditor } from "./Editor";
import { CardAbilitiesPanel } from "./Panel";
export const cardAbilitiesPresentation: ModulePresentation<
  CardModel,
  CardScoringCommand,
  CardScoringView
> = {
  id: "card-abilities",
  Editor: CardAbilitiesEditor,
  slots: { "before-hand": CardAbilitiesPanel },
};
