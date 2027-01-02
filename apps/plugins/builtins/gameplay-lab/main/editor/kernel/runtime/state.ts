import {
  byId,
  isObject,
  type Node,
  type Entity,
  type EntityId,
  type Fields,
  type Game,
  type Run,
  type Scalar,
  type Scene,
  type SceneState,
  type Value,
} from "../../protocol";
import { ensure } from "../../extension";
import { requireValue } from "../document";
import { resolveFields, resolveStatic, within } from "../validation/values";

export function emptyRun(game: Game, runId: string, seed: number): Run {
  ensure(!!runId && Number.isSafeInteger(seed), "需要有效的运行身份与随机种子");
  return {
    runId,
    revision: 0,
    sceneId: game.entrySceneId,
    scenes: [],
    tick: 0,
    tasks: [],
    nextSequence: 1,
    rng: seed >>> 0,
    globals: Object.fromEntries(
      game.globals.map((g) => [
        g.id,
        resolveStatic(game, undefined, g.initial) as Scalar,
      ]),
    ),
  };
}
export const active = (run: Run) => requireValue(byId(run.scenes, run.sceneId));
export function stamp(run: Run) {
  const { sceneId, revision, runId } = run;
  return { runId, revision, sceneId, generation: active(run).generation };
}
export function entityFor(
  game: Game,
  s: Scene,
  n: Node,
  id: EntityId,
  order: number,
  parent?: EntityId,
): Entity {
  const attrs = resolveFields(game, s, n.initial);
  for (const [key, value] of Object.entries(attrs)) {
    const def = requireValue(
      byId(s.attributes, key) ?? byId(game.attributes, key),
    );
    ensure(within(def, value), def.label + " 的初值不正确");
  }
  return {
    id,
    type: n.type,
    parent,
    name: n.name,
    props: resolveFields(game, s, n.props),
    attrs: attrs as Record<string, Scalar>,
    state: {},
    order,
  };
}
export type Address = {
  object: Record<string, Scalar>;
  id: string;
  owner?: EntityId;
  global: boolean;
};
export function address(
  run: Run,
  entity: (subject?: Value) => Entity,
  ref: Value,
): Address {
  ensure(
    isObject(ref) &&
      typeof ref.id === "string" &&
      (ref.ref === "global" || ref.ref === "attr"),
    "需要可写的属性或全局变量",
  );
  const owner = ref.ref === "attr" ? entity(ref.of) : undefined;
  const object = owner?.attrs ?? run.globals;
  ensure(Object.hasOwn(object, ref.id), "缺少属性 · " + ref.id);
  return { object, id: ref.id, owner: owner?.id, global: !owner };
}
export function write(
  game: Game,
  s: Scene,
  a: Address,
  value: Value,
  options: { add?: boolean; clamp?: boolean },
) {
  const def = requireValue(
    a.global
      ? byId(game.globals, a.id)
      : (byId(s.attributes, a.id) ?? byId(game.attributes, a.id)),
  );
  const before = a.object[a.id];
  let next = value;
  if (options.add) {
    ensure(
      typeof before === "number" && typeof value === "number",
      "只能增减数值",
    );
    next = before + value;
  }
  if (typeof next === "number" && options.clamp)
    next = Math.min(def.max ?? Infinity, Math.max(def.min ?? -Infinity, next));
  ensure(within(def, next), def.label + " 超出允许范围");
  a.object[a.id] = next;
  return {
    subject: a.owner,
    kind: a.global ? "global" : "attribute",
    key: a.id,
    before,
    after: next,
  };
}
export function readValue(
  game: Game,
  run: Run,
  scene: Scene,
  state: SceneState,
  entity: (subject?: Value) => Entity,
  data: Fields,
  v: Value,
  globalOnly = false,
): Value {
  const read = (x: Value): Value =>
    readValue(game, run, scene, state, entity, data, x, globalOnly);
  if (Array.isArray(v)) return v.map(read);
  if (!isObject(v)) return requireValue(v, "表达式缺少参数");
  if (globalOnly)
    ensure(
      !["node", "scene", "prototype", "count", "attr", "prop"].includes(
        String(v.ref),
      ) && !(v.ref === "param" && v.scope === "scene"),
      "整局规则不能读取场景",
    );
  if ("neg" in v) {
    const val = read(v.neg);
    ensure(typeof val === "number", "只有数值可以取负");
    return -val;
  }
  if (Array.isArray(v.text)) return v.text.map(read).join("");
  switch (v.ref) {
    case "attr":
    case "global": {
      const a = address(run, entity, v);
      return a.object[a.id];
    }
    case "prop": {
      const props = entity(v.of).props;
      ensure(Object.hasOwn(props, String(v.key)), "缺少配置 · " + v.key);
      return props[String(v.key)];
    }
    case "count":
      return state.entities.filter(
        (e) =>
          e.prototypeId === v.prototypeId &&
          (!v.parent || e.parent === entity(v.parent).id),
      ).length;
    case "event":
      ensure(Object.hasOwn(data, String(v.key)), "缺少事件参数 · " + v.key);
      return data[String(v.key)];
    default:
      return resolveStatic(game, scene, v);
  }
}
