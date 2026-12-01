import {
  validateModel,
  type Model,
} from "../../game-design/domains/turn/model";
import { copy } from "../../game-design/shared/utils";
import combination from "../../game-design/gameplays/card-scoring/example.json";
import development from "../../game-design/gameplays/resource-development/example.json";

export type TemplateId = "development" | "combination";
export const templates: readonly Model[] = [
  development,
  combination,
] as Model[];
export function isTemplateId(value: unknown): value is TemplateId {
  return value === "development" || value === "combination";
}
export function makeTemplate(id: TemplateId = "development"): Model {
  const template = templates.find((item) => item.id === id);
  if (!template || validateModel(template).length)
    throw new Error("内置模板无法读取，请更新应用后重试。");
  return copy(template);
}
export const exampleModel = makeTemplate;
