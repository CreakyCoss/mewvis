import type { ComponentType } from "react";
import type {
  EditHost,
  EditSnapshot,
  PlayHost,
  PlaySnapshot,
  EditReceipt,
} from "../contracts";
import type { VisibleEntity, Value, EditTarget } from "../../editor/protocol";
export type PlayerRegionProps = {
  host: PlayHost;
  snapshot: PlaySnapshot;
  entity: VisibleEntity;
  select: (item: VisibleEntity) => void;
};
export type PanelProps = { host: EditHost; snapshot: EditSnapshot };
export type CanvasProps = PanelProps & {
  entity: VisibleEntity;
  entities: VisibleEntity[];
  advanced: boolean;
  select: (item: VisibleEntity) => void;
};
export type FieldProps = PanelProps & {
  target: EditTarget;
  label: string;
  value: Value;
  set: (value: Value) => EditReceipt;
};
type Widgets = {
  player: PlayerRegionProps;
  canvas: CanvasProps;
  field: FieldProps;
  panel: PanelProps;
};
export type Preference = Readonly<
  Partial<Record<Slot, Readonly<Record<string, string>>>>
>;
export function playerRegions(
  registry: ViewRegistry,
  entities: VisibleEntity[],
) {
  return entities
    .map((entity) => ({
      entity,
      view: registry.resolve({
        slot: "player",
        type: entity.type,
        capabilities: entity.capabilities,
      }),
    }))
    .filter(({ view }) => view && view !== "text" && view !== "ambiguous");
}
export type Slot = "canvas" | "field" | "player" | "panel";
type ViewFor<S extends Slot> = {
  id: string;
  slot: S;
  type?: string;
  capability?: string;
  fallback?: boolean;
  render?: ComponentType<Widgets[S]>;
};
export type View = { [S in Slot]: ViewFor<S> }[Slot];
export type Match = {
  slot: Slot;
  type: string;
  capabilities?: string[];
  preferred?: string;
};
export type ViewRegistry = ReturnType<typeof createViewRegistry>;
export function createViewRegistry(
  items: readonly View[],
  preferences: Preference = {},
) {
  const views = items.map((d) => Object.freeze({ ...d }));
  if (new Set(views.map((x) => x.id)).size !== views.length)
    throw Error("视图标识重复");
  return {
    widget<S extends Slot>(slot: S, id?: string) {
      const view = views.find((v) => v.slot === slot && v.id === id);
      return view?.render as ComponentType<Widgets[S]> | undefined;
    },
    resolve({
      slot,
      type,
      capabilities = [],
      preferred = preferences[slot]?.[type],
    }: Match) {
      const eligible = views.filter(
        (v) =>
          v.slot === slot &&
          (!v.capability || capabilities.includes(v.capability)) &&
          (!v.type || v.type === type),
      );
      const matches = eligible.filter((v) => v.type === type);
      const byCapability = eligible.filter((v) => v.capability);
      const choices = matches.length
        ? matches
        : byCapability.length
          ? byCapability
          : eligible.filter((v) => v.fallback);
      if (choices.length > 1)
        return choices.find((v) => v.id === preferred)?.id ?? "ambiguous";
      return choices[0]?.id;
    },
  };
}
export const playerViews: View[] = [
  { slot: "player", id: "text", fallback: true },
  { slot: "player", type: "grid.map", id: "map" },
  { slot: "player", type: "graph.flow", id: "story" },
  { slot: "player", type: "core.container", id: "collection" },
];
export const editViews: View[] = [
  { slot: "field", id: "form", fallback: true },
  { slot: "field", id: "number", type: "integer" },
  { slot: "field", id: "node-link", type: "nodeRef" },
  { slot: "panel", id: "inspect", fallback: true },
  { slot: "panel", id: "route-properties", type: "grid.route" },
  { slot: "canvas", id: "outline", fallback: true },
  { slot: "canvas", id: "map-canvas", type: "grid.map" },
  { slot: "canvas", id: "flow-canvas", type: "graph.flow" },
];
