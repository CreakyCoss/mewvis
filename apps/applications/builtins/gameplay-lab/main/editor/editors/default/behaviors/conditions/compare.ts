import {
  number,
  string,
  within,
  type Field,
  type Values,
} from "../../../../core/scene/model";
import type { ConditionDefinition } from "../../../../core/behaviors/contracts";
import {
  attributeField,
  numberTarget,
  numberSubjectFields,
  subject,
  subjectField,
} from "../values";

const comparisons: Record<
  string,
  { label: string; test(left: number, right: number): boolean }
> = {
  lt: { label: "低于", test: (left, right) => left < right },
  lte: { label: "不高于", test: (left, right) => left <= right },
  eq: { label: "等于", test: (left, right) => left === right },
  gte: { label: "不低于", test: (left, right) => left >= right },
  gt: { label: "高于", test: (left, right) => left > right },
};

const comparisonFields: Field[] = [
  {
    key: "operator",
    label: "比较方式",
    type: "select",
    default: "lt",
    options: Object.fromEntries(
      Object.entries(comparisons).map(([key, { label }]) => [key, label]),
    ),
  },
  {
    key: "threshold",
    label: "比较值",
    type: "number",
    default: 0,
    min: -99999,
    max: 99999,
  },
];

function compare(left: number | undefined, props: Readonly<Values>) {
  const operator = string(props, "operator");
  return (
    left !== undefined &&
    comparisons[operator]?.test?.(left, number(props, "threshold")) === true
  );
}

export const compareNumber: ConditionDefinition = {
  kind: "condition",
  id: "number",
  label: "比较数值属性",
  fields: [...numberSubjectFields, attributeField, ...comparisonFields],
  test: (ctx, props) => compare(numberTarget(ctx, props)?.number.value, props),
};

export const compareDistance: ConditionDefinition = {
  kind: "condition",
  id: "distance",
  label: "比较格子距离",
  fields: [subjectField, ...comparisonFields],
  test(ctx, props) {
    const node = subject(ctx, string(props, "subject"));
    const grid = within(ctx.scene, ctx.owner.id, "grid");
    if (!node || !grid || grid.id !== within(ctx.scene, node.id, "grid")?.id)
      return false;

    const origin = ctx.readPosition(ctx.owner.id);
    const target = ctx.readPosition(node.id);
    if (!origin || !target) return false;
    return compare(
      Math.abs(origin.x - target.x) + Math.abs(origin.y - target.y),
      props,
    );
  },
};
