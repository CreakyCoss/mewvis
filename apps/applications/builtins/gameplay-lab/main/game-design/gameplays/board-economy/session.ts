import { copy, uid } from "../../shared/utils";
import type { BoardModel } from "./model";
import {
  advanceBoard,
  startBoard,
  type BoardCommand,
  type BoardState,
} from "./runtime";

/** A playable session; the caller decides if and where to save it. */
export interface BoardSession {
  id: string;
  model: BoardModel;
  seed: number;
  decisions: BoardCommand[];
  drivers: ("manual" | "basic")[];
  final: BoardState;
}

export function newBoardSession(model: BoardModel, seed = 42): BoardSession {
  return {
    id: uid("board-run"),
    model: copy(model),
    seed,
    decisions: [],
    drivers: [],
    final: startBoard(model, seed),
  };
}

export function advanceBoardSession<T extends BoardSession>(
  session: T,
  command: BoardCommand,
  driver: "manual" | "basic" = "manual",
): T {
  if (!["manual", "basic"].includes(driver)) throw new Error("操作来源无效。");
  const final = advanceBoard(session.model, session.final, command).state;
  return {
    ...copy(session),
    final,
    decisions: [...copy(session.decisions), copy(command)],
    drivers: [...session.drivers, driver],
  };
}

export function boardReplay(
  session: BoardSession,
  count = session.decisions.length,
): BoardState {
  if (!Number.isInteger(count) || count < 0 || count > session.decisions.length)
    throw new Error("回放步骤无效。");
  let state = startBoard(session.model, session.seed);
  for (const command of session.decisions.slice(0, count))
    state = advanceBoard(session.model, state, command).state;
  return state;
}

export function boardTimeline(session: BoardSession): BoardState[] {
  const states = [startBoard(session.model, session.seed)];
  for (const command of session.decisions)
    states.push(advanceBoard(session.model, states.at(-1)!, command).state);
  return states;
}
