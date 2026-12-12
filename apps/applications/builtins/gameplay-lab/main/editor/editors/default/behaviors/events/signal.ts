import type { EventDefinition } from "../../../../core/behaviors/contracts";

export const signal: EventDefinition = {
  kind: "event",
  id: "signal",
  label: "收到信号",
  fields: [
    { key: "name", label: "信号名称", type: "text", default: "" },
    {
      key: "scope",
      label: "信号来源",
      type: "select",
      default: "all",
      options: { all: "任意节点", source: "本节点" },
    },
  ],
  matches({ event, owner }, { name, scope }) {
    return (
      !!name &&
      event.type === "signal" &&
      event.data?.name === name &&
      (scope === "all" || event.actorId === owner.id)
    );
  },
};
