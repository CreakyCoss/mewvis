import { adjustNumber } from "./items/actions/adjust-number";
import { moveOnRoute } from "./items/actions/move-route";
import { selectChild } from "./items/actions/select-child";
import { compareDistance, compareNumber } from "./items/conditions/compare";
import { arrived, command } from "./items/events/basics";
import { createRegistry } from "./registry";

export const builtinItems = [
  command,
  arrived,
  compareNumber,
  compareDistance,
  moveOnRoute,
  adjustNumber,
  selectChild,
] as const;

export const behaviorRegistry = createRegistry(builtinItems);
export const { events, conditions, actions } = behaviorRegistry;
export { part } from "./resolve";
