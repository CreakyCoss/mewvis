import { parseDesignDocument } from "../../document";
import type { CardModel } from "../../shared/cards/model";
import combination from "./presets/combination.json";

export function createCardBaseline(): CardModel {
  const document = parseDesignDocument(combination);
  if (document.gameplayId !== "card-scoring")
    throw new Error("组合计分预设需要组合计分方案。");
  return document.model;
}
