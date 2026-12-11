import { findNode, string, type Values } from "../../../../core/scene/model";
import type {
  ActionDefinition,
  RuleContext,
} from "../../../../core/behaviors/contracts";

function childTarget(ctx: RuleContext, props: Readonly<Values>) {
  const container = findNode(ctx.scene, string(props, "container"));
  const target = string(ctx.owner.props, string(props, "reference"));
  const child = container?.children.find(({ id }) => id === target);
  return container && child ? { container, child } : undefined;
}

export const selectChild: ActionDefinition = {
  kind: "action",
  id: "select-child",
  label: "切换容器的当前节点",
  fields: [
    { key: "container", label: "容器", type: "reference", default: "" },
    {
      key: "reference",
      label: "目标引用",
      type: "property",
      valueType: "reference",
      default: "target",
    },
  ],
  ready: (ctx, props) => !!childTarget(ctx, props),
  execute(ctx, props) {
    const target = childTarget(ctx, props);
    if (target && ctx.selectChild(target.container.id, target.child.id)) {
      ctx.report(`已进入「${target.child.name}」。`);
    }
  },
};
