import { adjustNumber } from "./actions/adjust-number";
import { moveOnRoute } from "./actions/move-route";
import { selectChild } from "./actions/select-child";
import { compareDistance, compareNumber } from "./conditions/compare";
import { arrived, command } from "./events/basics";

export const builtinItems = [
  command,
  arrived,
  compareNumber,
  compareDistance,
  moveOnRoute,
  adjustNumber,
  selectChild,
] as const;

export { part } from "./resolve";
