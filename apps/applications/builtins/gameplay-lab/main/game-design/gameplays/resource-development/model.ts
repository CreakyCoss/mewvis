import type { NumericModel } from "../../shared/turns/model";
import { uid } from "../../shared/utils";

export function blankModel(name: string): NumericModel {
  return {
    format: "gameplay-model-v1",
    id: uid("model"),
    name,
    description: "",
    fields: [],
    capabilities: [],
    actions: [],
    goals: [],
    collections: [],
    flow: { actionsPerTurn: 2, maxRounds: 15, income: [] },
  };
}
