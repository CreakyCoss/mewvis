import type { CardModel } from "../../../../shared/cards/model";
import type { ModulePresentation } from "../../../../shared/ui/composition/slots";
import type {
  CardScoringCommand,
  CardScoringView,
} from "../../composition/contracts";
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
