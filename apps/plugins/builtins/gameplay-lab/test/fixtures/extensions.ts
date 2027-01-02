import type { LogicModule } from "../../main/editor/extension";
export const area: LogicModule = {
  id: "area",
  major: 1,
  requires: { core: 1, grid: 1 },
  definitions: [
    {
      kind: "capability",
      type: "area.bounds",
      label: "区域范围",
      access: "read",
    },
    {
      kind: "component",
      type: "area.rect",
      label: "矩形",
      parents: ["grid.map"],
      provides: ["grid.located", "area.bounds"],
      readCapability: {
        "grid.located": (_, e) => ({
          mapId: e.parent!,
          x: e.props.x,
          y: e.props.y,
        }),
        "area.bounds": (_, e) => ({ ...e.props, mapId: e.parent! }),
      },
      validate: (c) => {
        const parent = c.props(c.parent!),
          p = c.fields;
        if (
          Number(p.x) + Number(p.width) > Number(parent.width) ||
          Number(p.y) + Number(p.height) > Number(parent.height)
        )
          c.issue("OUTSIDE_PARENT", "区域超出地图范围");
      },
    },
    {
      kind: "condition",
      type: "area.contains",
      label: "位于区域内",
      domain: "scene",
      check: (c, a) => {
        const box = c.capability(c.entity(a.region), "area.bounds"),
          point = c.capability(c.entity(a.subject), "grid.located");
        return (
          point.mapId === box.mapId &&
          point.x >= box.x &&
          Number(point.x) < Number(box.x) + Number(box.width) &&
          point.y >= box.y &&
          Number(point.y) < Number(box.y) + Number(box.height)
        );
      },
    },
  ],
};
export const travel: LogicModule = {
  id: "travel",
  major: 1,
  requires: { core: 1, grid: 1 },
  definitions: [
    { kind: "event", type: "travel.blinked", label: "已传送", domain: "scene" },
    {
      kind: "action",
      type: "travel.blink",
      label: "传送",
      domain: "scene",
      requires: ["grid.movable"],
      execute: (c, a) => {
        const destination = c.entity(a.destination),
          point = c.capability(destination, "grid.located");
        c.invoke(c.entity(), "grid.movable", point);
        c.emit("travel.blinked", point, c.entity(), destination);
      },
    },
  ],
};
