import {
  byId,
  nodes,
  type Description,
  type FieldSpec,
  type Fields,
  type Part,
  type Value,
} from "../../../editor/protocol";
import { fieldDefault, type InspectorProps } from "./tools";
export type RuleContext = InspectorProps & {
  domain: "scene" | "game" | "prototype";
  subject?: string;
  prototypeId?: string;
  local?: "candidate" | "item";
};
export function availableBehaviors(ctx: RuleContext) {
  const { snap, scene, subject, prototypeId, domain } = ctx;
  if (domain === "game")
    return snap.inspect({ kind: "game", id: "game" }).behaviors;
  if (prototypeId)
    return snap.inspect({ kind: "prototype", id: prototypeId }).behaviors;
  return snap.inspect({
    kind: "node",
    sceneId: scene.id,
    id: subject ?? scene.root.id,
  }).behaviors;
}
type Option = { name: string; value: Value };
const names: Record<string, string> = {
  eq: "等于",
  ne: "不等于",
  lt: "小于",
  lte: "不大于",
  gt: "大于",
  gte: "不小于",
  self: "自身",
  actor: "触发对象",
  target: "目标对象",
  candidate: "候选对象",
  item: "选中对象",
  map: "整张地图",
  all: "全部",
  up: "向上",
  down: "向下",
  left: "向左",
  right: "向右",
  clamp: "限制在范围内",
  reject: "拒绝操作",
  replace: "替换",
  keep: "保留",
  stop: "到终点停止",
  wrap: "循环",
  game: "整局",
  scene: "场景",
  reset: "重置",
  resume: "继续",
};
export function optionLabel(value: string) {
  return Object.hasOwn(names, value) ? names[value] : value;
}
export function options(ctx: RuleContext, f: FieldSpec): Option[] {
  const { snap, scene, domain } = ctx;
  const { game } = snap;
  const local = domain === "scene",
    object = domain !== "game";
  const items: Option[] = [];
  const expression = f.kind === "expression",
    writable = f.kind === "variable";
  if (f.kind === "enum")
    return (f.choices ?? []).map((value) => ({
      value,
      name: optionLabel(value),
    }));
  if (f.kind === "scene")
    return game.scenes.map((s) => ({
      value: { ref: "scene", id: s.id },
      name: s.name,
    }));
  if (f.kind === "prototype")
    return game.prototypes.map((p) => ({
      value: { ref: "prototype", id: p.id },
      name: p.name,
    }));
  const contextual = ["actor", "target", ...(ctx.local ? [ctx.local] : [])];
  if (f.kind === "subject")
    for (const value of ["self", ...contextual])
      items.push({ value, name: names[value] });
  if (local && (f.kind === "node" || f.kind === "subject"))
    for (const n of nodes(scene.root)) {
      if (!f.targetTypes || f.targetTypes.includes(n.type))
        items.push({ name: n.name, value: { ref: "node", id: n.id } });
    }
  if (expression) {
    if (local)
      for (const p of scene.parameters)
        items.push({
          name: "本关参数 · " + p.label,
          value: { ref: "param", scope: "scene", id: p.id },
        });
    for (const p of game.parameters)
      items.push({
        name: "整局参数 · " + p.label,
        value: { ref: "param", scope: "game", id: p.id },
      });
  }
  if (writable || expression) {
    for (const p of game.globals)
      items.push({
        name: "全局变量 · " + p.label,
        value: { ref: "global", id: p.id },
      });
    if (object) {
      const attrs = [...(local ? scene.attributes : []), ...game.attributes];
      const own =
        local && ctx.subject ? byId(nodes(scene.root), ctx.subject) : undefined;
      for (const a of attrs)
        if (!own || Object.hasOwn(own.initial ?? {}, a.id))
          items.push({
            name: "自身 · " + a.label,
            value: { ref: "attr", of: "self", id: a.id },
          });
      if (local)
        for (const n of nodes(scene.root))
          for (const k of Object.keys(n.initial ?? {})) {
            items.push({
              name: n.name + " · " + (byId(attrs, k)?.label ?? k),
              value: { ref: "attr", of: { ref: "node", id: n.id }, id: k },
            });
          }
      for (const ofKey of contextual)
        for (const a of attrs)
          items.push({
            name: names[ofKey] + " · " + a.label,
            value: { ref: "attr", of: ofKey, id: a.id },
          });
    }
  }
  return items;
}
export function initial(ctx: RuleContext, f: FieldSpec): Value {
  if (f.default !== undefined) return structuredClone(f.default);
  return options(ctx, f)[0]?.value ?? fieldDefault(f);
}
export function buildPart(ctx: RuleContext, definition: Description): Part {
  const args: Fields = {};
  const type = definition.type;
  for (const [key, f] of Object.entries(definition.fields ?? {}))
    if (f.required || (f.default !== undefined && key !== "disabledReason"))
      args[key] = initial(ctx, f);
  if (["core.timer", "core.schedule", "core.cancel"].includes(type)) {
    args.scope = ctx.domain === "game" ? "game" : "scene";
    if (ctx.domain === "game") delete args.subject;
  }
  if (type === "graph.entered" || type === "grid.arrived")
    args.scope = "target";
  return { type, args };
}
export function nextPart(
  ctx: RuleContext,
  type: string,
  kind: "action" | "condition" | "event",
) {
  return buildPart(
    ctx,
    ctx.snap
      .describe()
      .definitions.find((d) => d.type === type && d.kind === kind)!,
  );
}
