import type { ActionDefinition } from "../../../../core/behaviors/contracts";

export const emitSignal: ActionDefinition = {
  kind: "action",
  id: "emit-signal",
  label: "发出信号",
  fields: [{ key: "name", label: "信号名称", type: "text", default: "" }],
  ready: (_, { name }) => typeof name === "string" && !!name.trim(),
  execute(ctx, { name }) {
    ctx.emit({
      type: "signal",
      actorId: ctx.event.actorId ?? ctx.owner.id,
      targetId: ctx.event.targetId,
      data: { name: String(name) },
    });
  },
};
