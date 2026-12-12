import {
  findNode,
  number,
  position,
  string,
  within,
  type Values,
} from "../../../../core/scene/model";
import type {
  ActionDefinition,
  RuleContext,
} from "../../../../core/behaviors/contracts";
import { inGrid } from "../../components/canvases/grid/definition";
import { subject, subjectField } from "../values";

function routeFor(ctx: RuleContext, props: Readonly<Values>) {
  const actor = subject(ctx, string(props, "subject"));
  const path = findNode(ctx.scene, string(props, "route"));
  const grid = path && within(ctx.scene, path.id, "grid");
  if (
    actor?.type !== "actor" ||
    path?.type !== "route" ||
    !grid ||
    grid.id !== within(ctx.scene, actor.id, "grid")?.id ||
    path.children.length < 2 ||
    path.children.some((tile) => !inGrid(grid, position(tile.props)))
  )
    return;

  const from = ctx.readPosition(actor.id);
  if (!from) return;
  const index =
    ctx.routeIndex(actor.id, path.id) ??
    path.children.findIndex((tile) => {
      const point = position(tile.props);
      return point.x === from.x && point.y === from.y;
    });
  const min = number(props, "minSteps");
  const max = number(props, "maxSteps");
  if (
    !Number.isSafeInteger(min) ||
    !Number.isSafeInteger(max) ||
    min < 1 ||
    max < min
  )
    return;
  if (props.boundary === "stop" && index >= path.children.length - 1) return;
  return { actor, path, grid, index, from, min, max };
}

export const moveOnRoute: ActionDefinition = {
  kind: "action",
  id: "move-route",
  label: "沿路径前进",
  fields: [
    { ...subjectField, default: "self" },
    {
      key: "route",
      label: "路线",
      type: "reference",
      nodeType: "route",
      scope: "grid",
      default: "",
    },
    {
      key: "minSteps",
      label: "最少步数",
      type: "number",
      default: 1,
      min: 1,
      max: 999,
    },
    {
      key: "maxSteps",
      label: "最多步数",
      type: "number",
      default: 1,
      min: 1,
      max: 999,
    },
    {
      key: "boundary",
      label: "路线终点",
      type: "select",
      default: "stop",
      options: { stop: "停止", wrap: "循环" },
    },
  ],
  ready: (ctx, props) => !!routeFor(ctx, props),
  execute(ctx, props) {
    const route = routeFor(ctx, props);
    if (!route) return;
    const { actor, path, grid, index, from, min, max } = route;
    const steps = ctx.randomInteger(min, max);
    const next = index + steps;
    const nextIndex =
      props.boundary === "wrap"
        ? next % path.children.length
        : Math.min(next, path.children.length - 1);
    const target = path.children[nextIndex];
    const to = position(target.props);
    ctx.move(actor.id, to, { id: path.id, index: nextIndex });
    const distance = props.boundary === "wrap" ? steps : nextIndex - index;
    ctx.report(`${actor.name}前进 ${distance} 步，到达「${target.name}」。`);
    ctx.emit({
      type: "arrived",
      actorId: actor.id,
      targetId: target.id,
      data: {
        gridId: grid.id,
        routeId: path.id,
        fromX: from.x,
        fromY: from.y,
        toX: to.x,
        toY: to.y,
      },
    });
  },
};
