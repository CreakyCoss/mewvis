import { string } from "../scene/model";
import type { BehaviorContext, BehaviorDefinition } from "./contracts";

const passage = (ctx: BehaviorContext, id: string) =>
  ctx.node.children.find(
    (child) => child.id === id && child.type === "passage",
  );

export const branches: BehaviorDefinition = {
  label: "剧情分支",
  accepts: "story",
  fields: [
    {
      key: "start",
      label: "起始段落",
      type: "reference",
      nodeType: "passage",
      scope: "story",
      default: "",
    },
  ],
  initialize(ctx) {
    const start =
      passage(ctx, string(ctx.props, "start")) ?? ctx.node.children[0];
    if (start) ctx.values(ctx.node).current = start.id;
  },
  controls(ctx) {
    const current = passage(ctx, string(ctx.values(ctx.node), "current"));
    return (current?.children ?? []).map((choice) => ({
      id: choice.id,
      label: choice.name,
      disabled: !passage(ctx, string(choice.props, "target")),
    }));
  },
  act(ctx, action) {
    const current = passage(ctx, string(ctx.values(ctx.node), "current"));
    const choice = current?.children.find(({ id }) => id === action);
    const next = choice && passage(ctx, string(choice.props, "target"));
    if (!next) return;
    ctx.values(ctx.node).current = next.id;
    ctx.report(
      next.children.length
        ? `已进入「${next.name}」。`
        : `到达结局「${next.name}」。`,
    );
  },
};
