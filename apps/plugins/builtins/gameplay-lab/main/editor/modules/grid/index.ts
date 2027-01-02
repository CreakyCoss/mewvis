import {
  ensure,
  compare,
  referenceId,
  type CheckContext,
  type Definition,
  type LogicModule,
  type ReadContext,
  type WriteContext,
} from "../../extension";
import type { Entity, Fields, FieldSpec, Value } from "../../protocol";
const positive = (label: string): FieldSpec => ({
  label,
  kind: "integer",
  min: 1,
  required: true,
});
const coordinates: Record<string, FieldSpec> = {
  x: { label: "横坐标", kind: "integer", min: 0 },
  y: { label: "纵坐标", kind: "integer", min: 0 },
};
const artwork: Record<string, FieldSpec> = {
  image: { kind: "asset", label: "图像" },
  marker: { kind: "string", label: "标记" },
  columns: { kind: "integer", label: "图集列数", min: 1 },
  rows: { kind: "integer", label: "图集行数", min: 1 },
  frame: { kind: "integer", label: "图块序号", min: 0 },
  compact: { kind: "boolean", label: "在图块上显示属性" },
};
const onMap = ["grid.map"];
const located = "grid.located",
  movable = "grid.movable";
function location(ctx: ReadContext, item: Entity): Fields {
  const parent = ctx.find(item.parent!);
  return {
    mapId: parent.type === "grid.route" ? parent.parent! : parent.id,
    x: item.state.x ?? item.props.x,
    y: item.state.y ?? item.props.y,
  };
}
function point(ctx: ReadContext, e: Entity) {
  return ctx.capability(e, located);
}
function distance(ctx: ReadContext, a: Fields) {
  const origin = point(ctx, ctx.entity()),
    other = point(ctx, ctx.entity(a.subject));
  ensure(origin.mapId === other.mapId, "目标不在同一张地图上");
  return (
    Math.abs(Number(origin.x) - Number(other.x)) +
    Math.abs(Number(origin.y) - Number(other.y))
  );
}
function inside(x: Value, y: Value, p: Fields) {
  return (
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(y) &&
    Number(x) >= 0 &&
    Number(y) >= 0 &&
    Number(x) < Number(p.width) &&
    Number(y) < Number(p.height)
  );
}
function validatePosition(c: CheckContext) {
  const parent =
    c.parent?.type === "grid.route" ? c.parentOf(c.parent.id) : c.parent;
  if (!parent) return;
  if (c.fields.startRoute) {
    const route = c.find(referenceId(c.fields.startRoute, "node"));
    if (
      route &&
      (route.type !== "grid.route" ||
        c.parentOf(route.id) !== parent ||
        !route.children?.length)
    )
      c.issue("TARGET_TYPE_MISMATCH", "起始路线必须在当前地图中", "startRoute");
  } else if (!inside(c.fields.x, c.fields.y, c.props(parent)))
    c.issue("OUTSIDE_PARENT", "位置超出地图范围");
}
function setPosition(ctx: WriteContext, actor: Entity, to: Fields) {
  const map = ctx.find(actor.parent!);
  ensure(
    map.id === to.mapId && inside(to.x, to.y, map.props),
    "无法移动到该位置",
  );
  ctx.state(actor, {
    x: to.x,
    y: to.y,
    route: to.route ?? "",
    index: to.index ?? -1,
  });
}
function initialize(c: WriteContext) {
  const actor = c.entity(),
    start = actor.props.startRoute;
  if (start) {
    const route = c.entity(start);
    const first = c.children(route)[0];
    ensure(route.type === "grid.route" && first, "起始路线为空");
    setPosition(c, actor, { ...point(c, first), route: route.id, index: 0 });
  } else setPosition(c, actor, location(c, actor));
}
function routePosition(c: ReadContext, a: Fields) {
  const actor = c.entity(),
    from = point(c, actor);
  const route = c.entity(
    c.read(a.route ?? { ref: "prop", of: "self", key: "startRoute" }),
  );
  const tiles = c.children(route);
  ensure(
    route.type === "grid.route" &&
      tiles.length >= 2 &&
      route.parent === from.mapId,
    "请选择同一地图内至少两个格子的路线",
  );
  let index = Number(actor.state.index);
  if (actor.state.route !== route.id || index < 0) {
    const found = tiles.flatMap((t, i) =>
      t.props.x === from.x && t.props.y === from.y ? [i] : [],
    );
    ensure(found.length === 1, "当前位置不能唯一确定路线起点");
    index = found[0];
  }
  const min = c.number(a.steps ?? a.minSteps),
    max = c.number(a.steps ?? a.maxSteps);
  ensure(
    Number.isSafeInteger(min) &&
      min > 0 &&
      Number.isSafeInteger(max + index) &&
      max >= min &&
      max - min < 4294967296,
    "移动步数无效",
  );
  const circular = a.boundary === "wrap";
  ensure(circular || index < tiles.length - 1, "已到达终点");
  return { actor, from, route, tiles, index, min, max, circular };
}
function move(c: WriteContext, a: Fields) {
  const { actor, from, route, tiles, index, min, max, circular } =
    routePosition(c, a);
  const steps = a.steps !== undefined ? min : c.random(min, max);
  const distance = circular ? steps : Math.min(steps, tiles.length - index - 1);
  ensure(distance > 0, "已到达终点");
  const next = (index + distance) % tiles.length;
  const tile = tiles[next],
    to = point(c, tile);
  c.invoke(actor, movable, { ...to, route: route.id, index: next });
  c.emit(
    "grid.arrived",
    {
      mapId: from.mapId,
      route: route.id,
      distance,
      wraps: Math.floor((index + distance) / tiles.length),
      from: index,
      to: next,
      fromX: from.x,
      fromY: from.y,
      x: to.x,
      y: to.y,
    },
    actor,
    tile,
  );
}
const directions: Record<string, [number, number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};
function step(c: WriteContext, a: Fields) {
  const actor = c.entity(),
    from = point(c, actor),
    dir = String(c.read(a.direction));
  const [dx, dy] = directions[dir];
  const to = {
    mapId: from.mapId,
    x: Number(from.x) + dx,
    y: Number(from.y) + dy,
  };
  c.invoke(actor, movable, to);
  c.emit(
    "grid.stepped",
    { ...to, fromX: from.x, fromY: from.y, direction: dir },
    actor,
  );
}
const subject: FieldSpec = {
  kind: "subject",
  label: "距离目标",
  default: "actor",
  required: true,
};
const scene = { domain: "scene" } as const;
const definitions: Definition[] = [
  { type: located, kind: "capability", access: "read", label: "位置" },
  {
    type: movable,
    kind: "capability",
    access: "write",
    requires: [located],
    label: "移动",
  },
  {
    kind: "component",
    type: "grid.map",
    label: "地图",
    parents: ["core.root", "core.container"],
    creation: "fixed",
    fields: {
      width: positive("宽度"),
      height: positive("高度"),
      background: { kind: "asset", label: "背景" },
      instructions: { kind: "string", label: "玩法说明" },
    },
  },
  {
    kind: "component",
    type: "grid.route",
    label: "路线",
    parents: onMap,
    children: ["grid.tile"],
    creation: "fixed",
  },
  {
    kind: "component",
    type: "grid.tile",
    label: "格子",
    parents: ["grid.map", "grid.route"],
    children: [],
    creation: "fixed",
    fields: { ...coordinates, ...artwork },
    provides: [located],
    readCapability: { [located]: location },
    validate: validatePosition,
  },
  {
    kind: "component",
    type: "grid.actor",
    label: "单位",
    parents: onMap,
    children: [],
    creation: "fixedOrInstance",
    fields: {
      ...coordinates,
      ...artwork,
      radius: { kind: "integer", label: "参考半径", min: 0 },
      startRoute: {
        kind: "node",
        label: "起始路线",
        targetTypes: ["grid.route"],
      },
    },
    provides: [located, movable],
    readCapability: { [located]: location },
    writeCapability: { [movable]: setPosition },
    initialize,
    validate: validatePosition,
  },
  ...["arrived", "stepped"].map((id): Definition => ({
    type: "grid." + id,
    kind: "event",
    label: id === "arrived" ? "沿路线到达" : "移动一格",
    ...scene,
    fields: {
      scope: {
        kind: "enum",
        label: "监听范围",
        choices: ["all", "actor", "target", "map"],
      },
    },
    matches: (c, a) =>
      a.scope !== "map" ||
      c.self?.id === c.event.data.mapId ||
      (!!c.self &&
        c.supports(c.self, located) &&
        point(c, c.self).mapId === c.event.data.mapId),
  })),
  {
    kind: "condition",
    type: "grid.distance",
    label: "距离判断",
    ...scene,
    requires: [located],
    fields: {
      subject,
      op: {
        kind: "enum",
        label: "比较方式",
        choices: ["lte", "lt", "eq", "gt", "gte", "ne"],
        required: true,
      },
      value: { kind: "expression", label: "距离", default: 1, required: true },
    },
    check: (c, a) => compare(distance(c, a), a.op, c.number(a.value)),
  },
  {
    kind: "query",
    type: "grid.distance",
    label: "按距离",
    ...scene,
    requires: [located],
    fields: { subject },
    query: distance,
  },
  {
    kind: "condition",
    type: "grid.atEnd",
    label: "已到终点",
    ...scene,
    fields: { subject: { kind: "subject", label: "对象", default: "self" } },
    check: (c, a) => {
      const e = c.entity(a.subject);
      return (
        !!e.state.route &&
        Number(e.state.index) ===
          c.children(c.find(String(e.state.route))).length - 1
      );
    },
  },
  {
    kind: "action",
    type: "grid.move",
    label: "沿路线前进",
    ...scene,
    requires: [movable],
    fields: {
      route: { kind: "node", label: "路线", targetTypes: ["grid.route"] },
      steps: { kind: "expression", label: "步数", default: 1 },
      minSteps: { kind: "expression", label: "随机最少步数" },
      maxSteps: { kind: "expression", label: "随机最多步数" },
      boundary: { kind: "enum", label: "边界", choices: ["stop", "wrap"] },
    },
    validatePart: (a, issue) => {
      if (
        a.steps === undefined
          ? a.minSteps === undefined || a.maxSteps === undefined
          : a.minSteps !== undefined || a.maxSteps !== undefined
      )
        issue("INVALID_STEPS", "固定步数与随机范围必须选一种");
      for (const n of [a.steps, a.minSteps, a.maxSteps])
        if (typeof n === "number" && (!Number.isSafeInteger(n) || n <= 0))
          issue("INVALID_STEPS", "步数必须为正整数");
      if (
        typeof a.minSteps === "number" &&
        typeof a.maxSteps === "number" &&
        a.minSteps > a.maxSteps
      )
        issue("INVALID_STEPS", "随机步数范围无效");
    },
    preflight: routePosition,
    execute: move,
  },
  {
    kind: "action",
    type: "grid.step",
    label: "移动一格",
    ...scene,
    requires: [movable],
    fields: {
      direction: {
        kind: "enum",
        label: "方向",
        choices: Object.keys(directions),
        required: true,
      },
    },
    preflight: (c, a) => {
      const p = point(c, c.entity()),
        map = c.find(String(p.mapId));
      const [dx, dy] = directions[String(c.read(a.direction))];
      ensure(
        inside(Number(p.x) + dx, Number(p.y) + dy, map.props),
        "已到地图边界",
      );
    },
    execute: step,
  },
];
export const grid: LogicModule = {
  id: "grid",
  major: 1,
  requires: { core: 1 },
  definitions,
};
