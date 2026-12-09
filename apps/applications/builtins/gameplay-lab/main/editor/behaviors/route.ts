import {
  findNode,
  inGrid,
  within,
  number,
  position,
  string,
  type Field,
  type SceneNode,
} from "../scene/model";
import type {
  BehaviorContext,
  BehaviorDefinition,
  MoveEvent,
} from "./contracts";

const routeField: Field = {
  key: "route",
  type: "reference",
  label: "路线",
  nodeType: "route",
  scope: "grid",
  default: "",
};

function route(ctx: BehaviorContext) {
  const node = findNode(ctx.scene, string(ctx.props, "route"));
  const grid = within(ctx.scene, ctx.node.id, "grid");
  if (
    node?.type !== "route" ||
    !grid ||
    within(ctx.scene, node.id, "grid")?.id !== grid.id ||
    node.children.length < 2 ||
    node.children.some((tile) => !inGrid(grid, position(tile.props)))
  )
    return [];
  return node.children;
}

function move(ctx: BehaviorContext, destination: SceneNode, step: number) {
  Object.assign(ctx.values(ctx.node), position(destination.props), { step });
}

function start(ctx: BehaviorContext) {
  const first = route(ctx)[0];
  if (first) move(ctx, first, 0);
}

export const rollRoute: BehaviorDefinition = {
  label: "掷骰移动",
  accepts: "actor",
  fields: [
    routeField,
    {
      key: "sides",
      label: "骰子面数",
      type: "number",
      default: 6,
      min: 2,
      max: 12,
    },
    {
      key: "balance",
      label: "初始资金",
      type: "number",
      default: 100,
      min: 0,
      max: 9999,
    },
  ],
  initialize(ctx) {
    start(ctx);
    ctx.values(ctx.node).balance = number(ctx.props, "balance");
  },
  controls(ctx) {
    return [{ id: "roll", label: "掷骰", disabled: !route(ctx).length }];
  },
  act(ctx, action, random) {
    const tiles = route(ctx);
    if (action !== "roll" || !tiles.length) return;
    const dice = 1 + Math.floor(random() * number(ctx.props, "sides"));
    const next = (number(ctx.values(ctx.node), "step") + dice) % tiles.length;
    const destination = tiles[next];
    move(ctx, destination, next);
    ctx.report(`${ctx.node.name}掷出 ${dice}，到达「${destination.name}」。`);
    return { actor: ctx.node, destination, action: "roll" };
  },
};

export const toll: BehaviorDefinition = {
  label: "落地收费",
  accepts: "tile",
  fields: [
    {
      key: "amount",
      label: "费用",
      type: "number",
      default: 10,
      min: 0,
      max: 9999,
    },
  ],
  afterMove(ctx, event) {
    if (event.action !== "roll" || event.destination.id !== ctx.node.id) return;
    const values = ctx.values(event.actor);
    const cost = Math.min(
      number(values, "balance"),
      number(ctx.props, "amount"),
    );
    values.balance = number(values, "balance") - cost;
    ctx.report(`「${ctx.node.name}」收取了 ${cost}，余额 ${values.balance}。`);
  },
};

export const followRoute: BehaviorDefinition = {
  label: "沿路径移动",
  accepts: "actor",
  fields: [
    routeField,
    {
      key: "health",
      label: "初始生命",
      type: "number",
      default: 3,
      min: 1,
      max: 999,
    },
  ],
  initialize(ctx) {
    start(ctx);
    ctx.values(ctx.node).health = number(ctx.props, "health");
  },
  controls(ctx) {
    const values = ctx.values(ctx.node);
    return [
      {
        id: "march",
        label: "推进一格",
        disabled:
          number(values, "health") <= 0 ||
          number(values, "step") >= route(ctx).length - 1,
      },
    ];
  },
  act(ctx, action): MoveEvent | void {
    const values = ctx.values(ctx.node);
    if (action !== "march" || number(values, "health") <= 0) return;
    const next = number(values, "step") + 1;
    const tiles = route(ctx);
    const destination = tiles[next];
    if (!destination) return;
    move(ctx, destination, next);
    ctx.report(
      next === tiles.length - 1
        ? "单位已到达路径终点。"
        : `${ctx.node.name}前进了一格。`,
    );
    return { actor: ctx.node, destination, action: "march" };
  },
};

export const attack: BehaviorDefinition = {
  label: "范围攻击",
  accepts: "actor",
  fields: [
    {
      key: "range",
      label: "射程",
      type: "number",
      default: 2,
      min: 1,
      max: 12,
    },
    {
      key: "damage",
      label: "伤害",
      type: "number",
      default: 1,
      min: 1,
      max: 999,
    },
  ],
  afterMove(ctx, event) {
    const grid = within(ctx.scene, ctx.node.id, "grid");
    if (
      event.action !== "march" ||
      ctx.node.id === event.actor.id ||
      !grid ||
      grid.id !== within(ctx.scene, event.actor.id, "grid")?.id
    )
      return;
    const a = position(ctx.values(ctx.node));
    const b = position(ctx.values(event.actor));
    const values = ctx.values(event.actor);
    if (
      number(values, "health") <= 0 ||
      Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > number(ctx.props, "range")
    )
      return;
    values.health = Math.max(
      0,
      number(values, "health") - number(ctx.props, "damage"),
    );
    if (values.health === 0) values.visible = false;
    ctx.report(
      values.health > 0
        ? `${ctx.node.name}命中，目标剩余 ${values.health} 点生命。`
        : `${ctx.node.name}击退了${event.actor.name}。`,
    );
  },
};
