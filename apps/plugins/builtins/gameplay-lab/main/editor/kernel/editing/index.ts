import {
  byId,
  nodes,
  readPath,
  equal,
  freeze,
  isObject,
  type Game,
  type Edit,
  type EditCommand,
  type EditTarget,
  type ApplyResult,
  type Reference,
} from "../../protocol";
import {
  blankScene,
  Problem,
  problemOf,
  requireValue,
  shape,
} from "../document";
import {
  allocator,
  indexGame,
  key,
  rewrite,
  target,
  type Index,
} from "../references";
import type { Registry } from "../registry";
import { validate } from "../validation";
import { resolveStatic } from "../validation/values";
import { copyTree, importScene } from "./copy";
function find<T extends { id: string }>(list: T[], id: string) {
  return requireValue(byId(list, id), "找不到对象 · " + id);
}
function remove<T extends { id: string }>(list: T[], id: string) {
  const object = find(list, id);
  list.splice(list.indexOf(object), 1);
  return object;
}
function insert<T>(list: T[], item: T, at?: number) {
  const i = at ?? list.length;
  if (!Number.isInteger(i) || i < 0 || i > list.length)
    throw new Problem("INVALID_INDEX", "插入位置无效");
  list.splice(i, 0, item);
}
function assign(o: Record<string, unknown>, key: string, value: unknown) {
  Object.defineProperty(o, key, {
    value,
    configurable: true,
    writable: true,
    enumerable: true,
  });
}
function patchDefinition<T extends { id: string }>(
  def: T,
  changes: Partial<Omit<T, "id">>,
) {
  for (const [key, value] of Object.entries(changes)) {
    if (key === "id") continue;
    if (value === undefined && ["min", "max", "choices"].includes(key))
      Reflect.deleteProperty(def, key);
    else assign(def, key, value);
  }
}
function applyOne(g: Game, c: Edit, map: Map<string, string>): Game {
  const scene = (id: string) => find(g.scenes, id);
  const local = (id: string) =>
    find(nodes(scene((c as { sceneId: string }).sceneId).root), id);
  const group = (id?: string) => (id ? scene(id) : g);
  switch (c.type) {
    case "replaceGame":
      return c.game;
    case "setTitle":
      g.title = c.title;
      break;
    case "setClock":
      if (c.ticksPerSecond !== undefined)
        g.clock = { ticksPerSecond: c.ticksPerSecond };
      else delete g.clock;
      break;
    case "insertScene":
      g.scenes.push(blankScene(c.sceneId, c.name));
      break;
    case "setEntryScene":
      g.entrySceneId = scene(c.sceneId).id;
      break;
    case "renameScene":
      scene(c.sceneId).name = c.name;
      break;
    case "removeScene":
      remove(g.scenes, c.sceneId);
      break;
    case "copyScene": {
      const s = scene(c.sceneId),
        id =
          c.newSceneId ??
          allocator(indexGame(g))({ kind: "scene", base: s.id });
      const draft = structuredClone(g),
        copy = byId(draft.scenes, s.id)!;
      map.set(key(target("scene", s.id)), id);
      rewrite(draft, indexGame(draft), map);
      copy.name = c.name ?? s.name + " 副本";
      g.scenes.push(copy);
      break;
    }
    case "importScene":
      importScene(g, c, map);
      break;
    case "insertNode":
      insert((local(c.parentId).children ??= []), c.node, c.index);
      break;
    case "renameNode":
      local(c.nodeId).name = c.name;
      break;
    case "copySubtree": {
      const s = scene(c.sceneId),
        dest = scene(c.targetSceneId ?? c.sceneId);
      copyTree(
        g,
        s,
        local(c.nodeId),
        dest,
        find(nodes(dest.root), c.parentId),
        map,
        c.index,
      );
      break;
    }
    case "moveNode":
    case "removeNode": {
      const s = scene(c.sceneId),
        n = local(c.nodeId);
      const parent = requireValue(
        nodes(s.root).find((item) => item.children?.includes(n)),
        "不能移动或删除根节点",
      );
      const ids = new Set(nodes(n).map((x) => x.id));
      if (c.type === "moveNode") {
        const dest = local(c.parentId);
        if (ids.has(dest.id))
          throw new Problem("PARENT_CYCLE", "不能移到自身或自己的子节点");
        remove(parent.children!, n.id);
        insert((dest.children ??= []), n, c.index);
      } else {
        remove(parent.children!, n.id);
        s.rules = s.rules.filter((r) => !r.ownerId || !ids.has(r.ownerId));
        if (s.authoring?.positions)
          s.authoring.positions = s.authoring.positions.filter(
            (x) => !ids.has(x.nodeId),
          );
      }
      break;
    }
    case "setProperty":
      assign((local(c.nodeId).props ??= {}), c.key, c.value);
      break;
    case "unbindProperty":
      delete local(c.nodeId).props?.[c.key];
      break;
    case "setInitial":
      assign((local(c.nodeId).initial ??= {}), c.attributeId, c.value);
      break;
    case "removeInitial":
      delete local(c.nodeId).initial?.[c.attributeId];
      break;
    case "setLayout": {
      local(c.nodeId);
      const list = ((scene(c.sceneId).authoring ??= {}).positions ??= []);
      const prior = list.find((p) => p.nodeId === c.nodeId);
      if (prior) {
        prior.x = c.x;
        prior.y = c.y;
      } else list.push({ nodeId: c.nodeId, x: c.x, y: c.y });
      break;
    }
    case "insertParameter":
      group(c.sceneId).parameters.push(c.parameter);
      break;
    case "insertAttribute":
      group(c.sceneId).attributes.push(c.attribute);
      break;
    case "setParameter":
    case "updateParameter":
    case "removeParameter":
    case "updateAttribute":
    case "removeAttribute": {
      const scope = c.scope === "game" ? g : scene(requireValue(c.sceneId));
      if (c.type === "setParameter")
        find(scope.parameters, c.id).value = c.value;
      if (c.type === "updateParameter")
        patchDefinition(find(scope.parameters, c.id), c.changes);
      if (c.type === "updateAttribute")
        patchDefinition(find(scope.attributes, c.id), c.changes);
      if (c.type === "removeParameter") remove(scope.parameters, c.id);
      if (c.type === "removeAttribute") remove(scope.attributes, c.id);
      break;
    }
    case "insertPrototype":
      g.prototypes.push(c.prototype);
      break;
    case "updatePrototype":
      Object.assign(find(g.prototypes, c.id), c.changes, { id: c.id });
      break;
    case "removePrototype":
      remove(g.prototypes, c.id);
      break;
    case "insertGlobal":
      g.globals.push(c.global);
      break;
    case "removeGlobal":
      remove(g.globals, c.id);
      break;
    case "updateGlobal":
      patchDefinition(find(g.globals, c.id), c.changes);
      break;
    case "setGlobalInitial":
      find(g.globals, c.id).initial = c.value;
      break;
    case "insertRule":
    case "replaceRule":
    case "removeRule":
    case "moveRule":
    case "setRuleOwner": {
      const rules = c.prototypeId
        ? find(g.prototypes, c.prototypeId).rules
        : c.sceneId
          ? scene(c.sceneId).rules
          : (g.rules ??= []);
      if (c.type === "insertRule") insert(rules, c.rule, c.index);
      else if (c.type === "moveRule")
        insert(rules, remove(rules, c.ruleId), c.index);
      else if (c.type === "removeRule") remove(rules, c.ruleId);
      else {
        const r = find(rules, c.ruleId);
        if (c.type === "replaceRule")
          rules[rules.indexOf(r)] = { ...c.rule, id: r.id };
        else {
          delete r.ownerId;
          delete r.ownerPrototypeId;
          if (c.ownerId) r.ownerId = c.ownerId;
          if (c.ownerPrototypeId) r.ownerPrototypeId = c.ownerPrototypeId;
        }
      }
      break;
    }
    case "bindParameter":
    case "detachParameter": {
      const { path, expected } = c;
      const record = readPath(g, path.slice(0, -1));
      if (
        !equal(readPath(g, path), expected) ||
        !record ||
        typeof record !== "object"
      )
        throw new Problem("STALE_PATH", "目标已变化");
      const s = path[0] === "scenes" ? g.scenes[Number(path[1])] : undefined;
      const ref = c.type === "bindParameter" ? c.parameter : expected;
      const validLocation = path.some(
        (key, i) =>
          (key === "args" &&
            i + 1 < path.length &&
            path.slice(0, i).includes("rules")) ||
          ((key === "initial" || key === "props") && i === path.length - 2) ||
          (key === "initial" && i === path.length - 1 && path[0] === "globals"),
      );
      if (
        !validLocation ||
        !isObject(ref) ||
        ref.ref !== "param" ||
        typeof ref.id !== "string" ||
        (ref.scope !== "game" && !(s && ref.scope === "scene"))
      )
        throw new Problem("INVALID_BINDING", "请选择可绑定的参数位置");
      if (
        c.type === "bindParameter" &&
        typeof expected === "object" &&
        (!isObject(expected) || expected.ref !== "param")
      )
        throw new Problem("INVALID_BINDING", "只能替换常量或已有参数");
      const value = resolveStatic(g, s, ref);
      const prior = resolveStatic(g, s, expected);
      if (typeof value !== typeof prior)
        throw new Problem("INVALID_BINDING", "参数值类型与原值不一致");
      assign(
        record as Record<string, unknown>,
        String(path.at(-1)),
        c.type === "bindParameter" ? ref : value,
      );
      break;
    }
    case "setAuthoringField": {
      const list = ((group(c.sceneId).authoring ??= {}).fields ??= []);
      const i = list.findIndex((x) => x.id === c.field.id);
      if (i < 0) list.push(c.field);
      else list[i] = c.field;
      break;
    }
    case "removeAuthoringField":
      remove(group(c.sceneId).authoring?.fields ?? [], c.id);
      break;
    default:
      throw new Problem("UNKNOWN_COMMAND", "未知编辑命令");
  }
  return g;
}
function localDefinition(game: Game, index: Index, id: string) {
  const item = index.objects.get(id);
  if (!item) return;
  const obj = readPath(game, item.path);
  if (!isObject(obj)) return obj;
  const {
    scenes,
    root,
    children,
    parameters,
    attributes,
    prototypes,
    rules,
    globals,
    authoring,
    ...own
  } = obj;
  return {
    ...own,
    order: [scenes, children, rules].map((list) =>
      Array.isArray(list) ? list.map((x) => x.id) : [],
    ),
    positions: isObject(authoring) ? authoring.positions : undefined,
  };
}
function changesOf(prev: Game, next: Game, old: Index, after: Index) {
  const changes: EditTarget[] = [];
  const changed = new Set<string>();
  for (const id of new Set([...old.objects.keys(), ...after.objects.keys()])) {
    if (
      !equal(localDefinition(prev, old, id), localDefinition(next, after, id))
    ) {
      changed.add(id);
      changes.push((after.objects.get(id) ?? old.objects.get(id))!.target);
    }
  }
  const impact = old.refs.filter((r) => changed.has(key(r.target)));
  return { changes, impact };
}
export function apply(
  registry: Registry,
  game: Game,
  command: EditCommand,
): ApplyResult {
  let impact: Reference[] = [];
  try {
    const commands = structuredClone(
      command.type === "batch" ? command.commands : [command],
    );
    const before = validate(registry, game);
    if (
      !before.saveable ||
      before.diagnostics.some((d) =>
        ["UNKNOWN_DEFINITION", "MODULE_MISSING"].includes(d.code),
      )
    )
      throw new Problem("READ_ONLY", "游戏包含无法安全处理的定义");
    let next = structuredClone(game);
    const idMap = new Map<string, string>();
    for (const cmd of commands) {
      const local = new Map<string, string>();
      next = applyOne(next, cmd, local);
      for (const [k, v] of local) idMap.set(k, v);
    }
    const malformed = shape(next);
    if (malformed)
      return { status: "rejected", diagnostics: [malformed], impact };
    let result = validate(registry, next);
    if (
      !equal(next.requires, result.requires) &&
      !result.diagnostics.some((d) =>
        ["UNKNOWN_DEFINITION", "MODULE_MISSING"].includes(d.code),
      )
    ) {
      next.requires = result.requires;
      result = validate(registry, next);
    }
    if (equal(next, game))
      return { status: "unchanged", diagnostics: result.diagnostics, impact };
    const delta = changesOf(game, next, indexGame(game), indexGame(next));
    impact = delta.impact;
    const introduced = result.diagnostics.filter(
      (d) =>
        d.blocks.includes("commit") &&
        !before.diagnostics.some(
          (p) =>
            p.code === d.code &&
            equal(p.source, d.source) &&
            d.message === p.message &&
            equal(d.path, p.path),
        ),
    );
    for (const d of result.diagnostics)
      if (["MODULE_MISSING", "UNKNOWN_DEFINITION"].includes(d.code))
        introduced.push(d);
    if (introduced.length) {
      const fixable = [
        "ENTRY_IN_USE",
        "REFERENCE_IN_USE",
        "DEPENDENT_VALUE_OUT_OF_RANGE",
      ];
      const removed = commands.some(
        (c) => c.type.startsWith("remove") || c.type === "updateAttribute",
      );
      const needs =
        removed && introduced.every((d) => fixable.includes(d.code));
      return {
        status: needs ? "needsResolution" : "rejected",
        diagnostics: introduced,
        impact,
      };
    }
    return {
      status: "ready",
      next: freeze(next),
      ...delta,
      idMap: Object.fromEntries(idMap),
      diagnostics: result.diagnostics,
      playable: result.playable,
    };
  } catch (e) {
    const d = problemOf(e);
    return {
      status: [
        "EXTERNAL_BINDING",
        "CLOCK_CONFLICT",
        "SHARE_CONFLICT",
        "GAME_IMPACT",
      ].includes(d.code)
        ? "needsResolution"
        : "rejected",
      diagnostics: [d],
      impact,
    };
  }
}
