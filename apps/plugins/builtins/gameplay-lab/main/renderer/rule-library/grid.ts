import {
  byId,
  isObject,
  type Game,
  type Node,
  type Scene,
  type Rule,
  type Value,
} from "../../editor/protocol";

type Setup = { node: Node; scene: Scene; game: Game; map?: Node };
function coordinate(g: Game, s: Scene, value?: Value) {
  return isObject(value) && value.ref === "param"
    ? byId(
        value.scope === "game" ? g.parameters : s.parameters,
        String(value.id),
      )?.value
    : value;
}
export function routes({ game, scene, node, map }: Setup) {
  const routes =
    map?.children?.filter(
      (x) => x.type === "grid.route" && (x.children?.length ?? 0) >= 2,
    ) ?? [];
  const start = node.props?.startRoute;
  const origin = (
    isObject(start) ? byId(routes, String(start.id))?.children?.[0] : node
  )?.props;
  if (!origin) return [];
  return routes.filter((r) => {
    if (isObject(start) && start.id === r.id) return true;
    const matches = r.children!.filter((tile) =>
      ["x", "y"].every((k) => {
        const value = coordinate(game, scene, origin[k]);
        return (
          typeof value === "number" &&
          value === coordinate(game, scene, tile.props?.[k])
        );
      }),
    );
    return matches.length === 1 && matches[0] !== r.children!.at(-1);
  });
}
export function directions(ownerId: string): Omit<Rule, "id">[] {
  return [
    ["up", "向上"],
    ["down", "向下"],
    ["left", "向左"],
    ["right", "向右"],
  ].map(([direction, label]) => ({
    ownerId,
    on: { type: "core.command", args: { label } },
    then: [{ type: "grid.step", args: { direction } }],
  }));
}
export function advance(ownerId: string, route: Node): Omit<Rule, "id"> {
  return {
    ownerId,
    on: { type: "core.command", args: { label: "沿" + route.name + "前进" } },
    then: [
      {
        type: "grid.move",
        args: {
          route: { ref: "node", id: route.id },
          steps: 1,
          boundary: "stop",
        },
      },
    ],
  };
}
export function landing(
  ownerId: string,
  attribute: string,
  amount: number,
  threshold?: number,
): Omit<Rule, "id"> {
  const target = { ref: "attr", of: "actor", id: attribute };
  return {
    ownerId,
    on: { type: "grid.arrived", args: { scope: "target" } },
    when: {
      all: [
        { type: "core.hasAttribute", args: { attribute: target } },
        ...(threshold !== undefined
          ? [
              {
                type: "core.compare",
                args: { left: target, op: "lt", right: threshold },
              },
            ]
          : []),
      ],
    },
    then: [
      { type: "core.add", args: { target, delta: amount, overflow: "clamp" } },
    ],
  };
}
