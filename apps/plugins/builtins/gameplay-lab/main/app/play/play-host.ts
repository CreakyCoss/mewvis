import { equal, isObject } from "../../editor/protocol";
import type {
  AssetReader,
  PlayHost,
  PlaySnapshot,
} from "../../renderer/contracts";
import type { RunSession, RunView } from "./run-session";

function visibleIds(value: unknown) {
  const ids = new Set<string>();
  function collect(v: unknown) {
    if (Array.isArray(v)) v.forEach(collect);
    else if (isObject(v)) {
      if (v.ref === "asset" && typeof v.id === "string") ids.add(v.id);
      Object.values(v).forEach(collect);
    }
  }
  collect(value);
  return [...ids].sort();
}
function allowed(reader: AssetReader, ids: string[]): AssetReader {
  return {
    acquire(id, signal) {
      return ids.includes(id)
        ? reader.acquire(id, signal)
        : Promise.reject(Error("资源不可见"));
    },
  };
}
export function createPlayHost(
  session: RunSession,
  reader: AssetReader,
): PlayHost {
  let previous: RunView | undefined,
    snapshot: PlaySnapshot,
    keys: string | undefined;
  function read() {
    const state = session.read();
    if (previous !== state) {
      const { projection, commands, reports } = state;
      const run = session.current();
      const ids = visibleIds(projection.entities),
        key = JSON.stringify(ids);
      snapshot = {
        projection,
        commands: state.paused
          ? commands.map((c) => ({
              ...c,
              disabled: c.disabled ?? "游戏已暂停",
            }))
          : commands,
        reports: [...reports],
        assets: key === keys ? snapshot.assets : allowed(reader, ids),
        options: (input) => {
          if (
            !commands.some(
              (c) => c.manual && !c.disabled && equal(input, c.input),
            )
          )
            throw Error("当前操作无需选择目标");
          return session.options(input, run);
        },
      };
      keys = key;
      previous = state;
    }
    return snapshot;
  }
  return { read, subscribe: session.subscribe, send: session.send };
}
