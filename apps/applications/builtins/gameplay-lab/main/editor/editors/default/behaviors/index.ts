import { adjustNumber } from "./actions/adjust-number";
import { emitSignal } from "./actions/emit-signal";
import { finishRun, reportMessage } from "./actions/outcome";
import { signal } from "./events/signal";
import { moveOnRoute } from "./actions/move-route";
import { selectChild } from "./actions/select-child";
import { compareDistance, compareNumber } from "./conditions/compare";
import { arrived, command } from "./events/basics";

export const builtinItems = [
  command,
  arrived,
  signal,
  compareNumber,
  compareDistance,
  moveOnRoute,
  adjustNumber,
  selectChild,
  emitSignal,
  reportMessage,
  finishRun,
] as const;
