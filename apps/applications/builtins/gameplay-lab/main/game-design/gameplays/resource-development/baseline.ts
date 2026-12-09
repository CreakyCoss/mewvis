import { parseDesignDocument } from "../../document";
import type { NumericModel } from "../../shared/turns/model";
import development from "./presets/development.json";

export function createResourceBaseline(): NumericModel {
  const document = parseDesignDocument(development);
  if (document.gameplayId !== "resource-development")
    throw new Error("回合资源发展预设需要资源发展方案。");
  return document.model;
}
