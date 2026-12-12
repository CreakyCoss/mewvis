import { within } from "../../../../core/scene/model";
import type { EventDefinition } from "../../../../core/behaviors/contracts";

export const command: EventDefinition = {
  kind: "event",
  id: "command",
  label: "点击操作按钮",
  fields: [{ key: "label", label: "按钮文字", type: "text", default: "" }],
  matches: ({ event }) =>
    event.type === "command" && event.recipient !== undefined,
  control(owner, props) {
    return {
      label: String(props.label || owner.name || "执行规则"),
      event: { type: "command", actorId: owner.id },
    };
  },
};

export const arrived: EventDefinition = {
  kind: "event",
  id: "arrived",
  label: "单位到达",
  fields: [
    {
      key: "scope",
      label: "到达范围",
      type: "select",
      default: "self",
      options: {
        self: "落到本节点",
        grid: "到达同一地图的任意节点",
        source: "本节点完成移动",
      },
    },
  ],
  matches(ctx, props) {
    if (ctx.event.type !== "arrived") return false;
    if (props.scope === "self") return ctx.event.targetId === ctx.owner.id;
    if (props.scope === "source") return ctx.event.actorId === ctx.owner.id;
    const grid = within(ctx.scene, ctx.owner.id, "grid");
    return !!grid && ctx.event.data?.gridId === grid.id;
  },
};
