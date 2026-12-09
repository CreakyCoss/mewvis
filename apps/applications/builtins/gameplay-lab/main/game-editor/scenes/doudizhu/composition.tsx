import {
  assembledModuleEditors,
  renderModuleSlot,
} from "../../tools/composition/slots";
import { heroesPresentation } from "../../extensions/doudizhu/heroes/ui";
import type { DoudizhuModel } from "../../../game-design/gameplays/doudizhu/model";
import { DoudizhuTable, type DoudizhuTableProps } from "./Table";
import { resolveDoudizhuComposition } from "../../../game-design/gameplays/doudizhu/composition/catalog";

// UI registration is separate from deterministic runtime registration.
export const doudizhuPresentations = [heroesPresentation] as const;
export const doudizhuModuleEditors = (model: DoudizhuModel) =>
  assembledModuleEditors(
    resolveDoudizhuComposition(model, true),
    doudizhuPresentations,
  );
export function ComposedDoudizhuTable(
  props: Omit<DoudizhuTableProps, "slots">,
) {
  const composition = resolveDoudizhuComposition(props.model);
  return (
    <DoudizhuTable
      {...props}
      slots={{
        beforeHand: renderModuleSlot(
          composition,
          doudizhuPresentations,
          "before-hand",
          props,
        ),
        opponent: (seat) =>
          renderModuleSlot(composition, doudizhuPresentations, "opponent", {
            ...props,
            seat,
          }),
      }}
    />
  );
}
