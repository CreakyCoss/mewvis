import {
  byId,
  isObject,
  nodes,
  type Fields,
  type Game,
  type Value,
} from "../../editor/protocol";
import type { ProjectCover } from "./project";

export const defaultCover: ProjectCover = {
  source: "art",
  x: 50,
  y: 50,
  zoom: 100,
};
export type Picture = {
  background?: string;
  sprites?: {
    asset: string;
    columns: number;
    rows: number;
    frames: number[];
    composition?: "trail" | "crossing";
  };
  scene?: {
    name: string;
    text?: string;
    paths: string[];
    markers: { x: number; y: number; label: string; frame?: number }[];
  };
};

function assetId(value: Value | undefined) {
  return isObject(value) &&
    value.ref === "asset" &&
    typeof value.id === "string"
    ? value.id
    : undefined;
}
// Derive a poster from the entry scene. Renaming, copying and importing games
// do not depend on a template id or the availability of the original catalog.
export function projectArt(
  game: Game,
  cover: ProjectCover = defaultCover,
): Picture {
  if (cover.source === "asset") return { background: cover.assetId };
  const scene = byId(game.scenes, game.entrySceneId);
  if (!scene) return {};
  const all = nodes(scene.root);
  const map = all.find((n) => n.type === "grid.map");
  const backdrop = all.find((n) => assetId(n.props?.background));
  const background =
    assetId(map?.props?.background) ?? assetId(backdrop?.props?.background);
  const picture: Picture = { background };
  if (!map) {
    const flow = all.find((n) => n.type === "graph.flow");
    const entry = flow?.props?.entry;
    const start = isObject(entry)
      ? all.find((n) => n.id === entry.id)
      : undefined;
    picture.background =
      assetId(start?.props?.image) ??
      assetId(flow?.props?.image) ??
      background ??
      assetId(all.find((n) => assetId(n.props?.image))?.props?.image);
    if (cover.source === "scene")
      picture.scene = {
        name: start?.name ?? scene.name,
        text: String(start?.props?.body ?? ""),
        paths: [],
        markers: [],
      };
    return picture;
  }
  const routes = map.children?.filter((n) => n.type === "grid.route") ?? [];
  const pieces = nodes(map).filter(
    (n) => n.type === "grid.actor" || n.type === "grid.tile",
  );
  const sheet = pieces.find((n) => assetId(n.props?.image))?.props;
  const asset = assetId(sheet?.image);
  const matches = (props?: Fields) => asset && assetId(props?.image) === asset;
  if (sheet && asset) {
    let frames = pieces
      .filter((n) => matches(n.props))
      .map((n) => Number(n.props?.frame ?? 0));
    // A map may also bring actors on stage later. Use their declared artwork
    // alongside the fixed pieces, without executing a rule or loading a template.
    if (cover.source === "art" && frames.length < 5) {
      const fixed = [...new Set(frames)];
      const incoming = new Set<number>();
      for (const rule of scene.rules)
        for (const action of rule.then) {
          const props = action.args.props;
          if (
            action.type !== "core.spawn" ||
            !isObject(props) ||
            !matches(props)
          )
            continue;
          const frame = Number(props.frame ?? 0);
          if (Number.isInteger(frame) && !fixed.includes(frame))
            incoming.add(frame);
        }
      if (incoming.size) {
        const guests = [...incoming];
        const repeated = frames.filter((f, i) => frames.indexOf(f) !== i);
        frames = [...fixed, ...repeated]
          .flatMap((f, i) => (i < guests.length ? [f, guests[i]] : [f]))
          .concat(guests.slice(frames.length));
      }
    }
    picture.sprites = {
      asset,
      columns: Number(sheet.columns ?? 1),
      rows: Number(sheet.rows ?? 1),
      composition: routes.length > 1 ? "crossing" : "trail",
      frames: frames.slice(0, 5),
    };
  }
  if (cover.source === "scene") {
    const coord = (props?: Fields) => ({
      x: ((Number(props?.x ?? 0) + 0.5) * 100) / Number(map.props?.width ?? 1),
      y: ((Number(props?.y ?? 0) + 0.5) * 100) / Number(map.props?.height ?? 1),
    });
    picture.scene = {
      name: scene.name,
      paths: routes.map((route) =>
        (route.children ?? [])
          .map((tile) => {
            const p = coord(tile.props);
            return p.x + "," + p.y;
          })
          .join(" "),
      ),
      markers: pieces
        .filter(
          (n) =>
            n.props?.x !== undefined &&
            (n.props.marker !== "" || matches(n.props)),
        )
        .slice(0, 64)
        .map((n) => ({
          ...coord(n.props),
          label: String(n.props?.marker ?? n.name),
          frame: matches(n.props) ? Number(n.props?.frame ?? 0) : undefined,
        })),
    };
  }
  return picture;
}
