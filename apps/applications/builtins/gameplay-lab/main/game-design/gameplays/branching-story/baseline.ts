import { parseDesignDocument } from "../../document";
import mistHarbor from "./presets/mist-harbor.json";
import type { NarrativeModel } from "./model";

export function createStoryBaseline(): NarrativeModel {
  const document = parseDesignDocument(mistHarbor);
  if (document.gameplayId !== "branching-story")
    throw new Error("雾港来信需要分支剧情方案。");
  return document.model;
}
