import { storyDefinition } from "./definition";
import { storyEditor } from "./editor";
import { storyPreview } from "./preview";

export const story = {
  ...storyDefinition,
  editor: storyEditor,
  preview: storyPreview,
};
