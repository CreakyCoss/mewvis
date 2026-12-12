import {
  findNode,
  string,
  type Field,
  type Values,
} from "../../../core/scene/model";
import type { RuleContext } from "../../../core/behaviors/contracts";

export const subjectField = {
  key: "subject",
  label: "对象",
  type: "select",
  default: "actor",
  options: { self: "当前节点", actor: "触发者" },
} satisfies Field;

export const numberSubjectFields = [
  { ...subjectField, options: { ...subjectField.options, node: "指定节点" } },
  { key: "node", label: "指定节点", type: "reference", default: "" },
] as const satisfies readonly Field[];

export const attributeField = {
  key: "attribute",
  label: "属性",
  type: "attribute",
  default: "",
  search: { scope: "grid", when: { key: "subject", value: "actor" } },
  target: { key: "node", when: { key: "subject", value: "node" } },
} satisfies Field;

export function subject(ctx: RuleContext, ref: string) {
  if (ref === "self") return ctx.owner;
  return ctx.event.actorId ? findNode(ctx.scene, ctx.event.actorId) : undefined;
}

export function numberTarget(ctx: RuleContext, props: Readonly<Values>) {
  const target = string(props, "subject");
  const node =
    target === "node"
      ? findNode(ctx.scene, string(props, "node"))
      : subject(ctx, target);
  const attributeId = string(props, "attribute");
  const number = node && ctx.readNumber(node.id, attributeId);
  return node && number ? { node, attributeId, number } : undefined;
}
