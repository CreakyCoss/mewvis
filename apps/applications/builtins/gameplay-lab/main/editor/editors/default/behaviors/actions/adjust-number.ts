import { number } from "../../../../core/scene/model";
import type { ActionDefinition } from "../../../../core/behaviors/contracts";
import { attributeField, numberTarget, subjectField } from "../values";

export const adjustNumber: ActionDefinition = {
  kind: "action",
  id: "adjust-number",
  label: "增减数值属性",
  fields: [
    subjectField,
    attributeField,
    {
      key: "amount",
      label: "变化量（正增负减）",
      type: "number",
      default: 10,
      min: -99999,
      max: 99999,
    },
  ],
  ready: (ctx, props) => !!numberTarget(ctx, props),
  execute(ctx, props) {
    const target = numberTarget(ctx, props);
    if (!target) return;
    const {
      node,
      attributeId,
      number: { label, value },
    } = target;
    const next = ctx.writeNumber(
      node.id,
      attributeId,
      value + number(props, "amount"),
    );
    if (next === undefined || next === value) return;
    ctx.report(
      `「${ctx.owner.name}」触发，${node.name}的${label} ${value} → ${next}。`,
    );
  },
};
