import { parseDesignDocument } from "../../document";
import harbor from "./presets/harbor.json";
import type { BoardModel } from "./model";

export function createBoardBaseline(): BoardModel {
  const document = parseDesignDocument(harbor);
  if (document.gameplayId !== "board-economy")
    throw new Error("港湾地产需要棋盘经济方案。");
  return document.model;
}
