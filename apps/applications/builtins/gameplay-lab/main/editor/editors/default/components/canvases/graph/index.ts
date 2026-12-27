import { graphDefinition } from "./definition";
import { graphEditor } from "./editor";
import { graphPreview } from "./preview";

export const graph = {
  ...graphDefinition,
  editor: graphEditor,
  preview: graphPreview,
};
