import type { BehaviorDefinition } from "./contracts";
import { attack, followRoute, rollRoute, toll } from "./route";
import { branches } from "./story";

export const behaviors: Record<string, BehaviorDefinition> = {
  "roll-route": rollRoute,
  toll,
  "follow-route": followRoute,
  attack,
  branches,
};
