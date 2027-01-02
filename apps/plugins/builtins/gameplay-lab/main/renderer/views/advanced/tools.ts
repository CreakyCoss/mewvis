import {
  nodes,
  type Attribute,
  type EditCommand,
  type EditTarget,
  type FieldSpec,
  type Node,
  type Scene,
  type Value,
} from "../../../editor/protocol";
import type { EditHost, EditSnapshot } from "../../contracts";
export type InspectorProps = {
  snap: EditSnapshot;
  host: EditHost;
  scene: Scene;
  perform: Perform;
};
export type Perform = (
  command: EditCommand,
  focus?: EditTarget,
  preview?: boolean,
) => boolean;
export const nodeTarget = (sceneId: string, id: string): EditTarget => ({
  kind: "node",
  sceneId,
  id,
});
export const defaultValue = (def: Attribute) => {
  if (def.type === "integer" || def.type === "number")
    return Math.min(def.max ?? Infinity, Math.max(0, def.min ?? -Infinity));
  if (def.type === "boolean") return false;
  return def.choices?.[0] ?? "";
};
export function fieldDefault(f: FieldSpec): Value {
  return (
    f.default ??
    (f.kind === "integer" || f.kind === "number"
      ? (f.min ?? 0)
      : f.kind === "boolean"
        ? false
        : (f.choices?.[0] ?? ""))
  );
}
export function makeNode(
  snap: EditSnapshot,
  scene: Scene,
  parent: Node,
  type: string,
) {
  const def = snap
    .describe()
    .definitions.find((d) => d.type === type && d.kind === "component")!;
  const [id, first] = snap.planIds(
    [type.split(".").at(-1)!, "passage"].map((base) => ({
      kind: "node",
      sceneId: scene.id,
      base,
    })),
  );
  const node: Node = {
    id,
    type,
    name:
      def.label +
      " " +
      ((parent.children?.filter((x) => x.type === type).length ?? 0) + 1),
  };
  for (const [key, spec] of Object.entries(def.fields ?? {}))
    if (spec.required && spec.kind !== "node" && spec.kind !== "asset")
      (node.props ??= {})[key] = fieldDefault(spec);
  switch (type) {
    case "grid.map":
      node.props = { width: 10, height: 8 };
      break;
    case "grid.actor":
    case "grid.tile": {
      const map =
        parent.type === "grid.map"
          ? parent
          : nodes(scene.root).find((n) => n.children?.includes(parent));
      const width = Number(map?.props?.width) || 1,
        height = Number(map?.props?.height) || 1;
      const taken = new Set(
        (map ? nodes(map) : []).flatMap((n) =>
          n.props?.x === undefined
            ? []
            : [Number(n.props.y) * width + Number(n.props.x)],
        ),
      );
      let i = 0;
      while (taken.has(i) && i + 1 < width * height) i++;
      node.props = { x: i % width, y: Math.floor(i / width) };
      break;
    }
    case "graph.flow":
      node.children = [
        {
          id: first,
          name: "开场",
          type: "graph.passage",
          props: { body: "请写下故事的开场。" },
        },
      ];
      node.props = { entry: { ref: "node", id: first } };
      break;
    case "graph.passage":
      node.props = { body: "" };
      break;
    case "graph.choice": {
      const flow = nodes(scene.root).find((n) => n.children?.includes(parent));
      const dest = flow?.children?.find((c) => c !== parent);
      node.props = { target: { ref: "node", id: dest?.id ?? parent.id } };
      break;
    }
  }
  return node;
}
export { labelRule, ruleList } from "../shared/rules";
export function ruleOwner(snap: EditSnapshot, t: EditTarget = snap.target) {
  const prototypeId = t.kind === "prototype" ? t.id : t.prototypeId;
  return prototypeId
    ? { prototypeId }
    : t.kind === "game" || (t.kind === "rule" && !t.sceneId)
      ? {}
      : { sceneId: snap.sceneId };
}
export function buttonText(entry: { label: string; type: string }) {
  return entry.label + " · " + entry.type;
}

export function shift<T>(list: T[], from: number, to: number) {
  const copy = list.slice();
  copy.splice(to, 0, ...copy.splice(from, 1));
  return copy;
}
