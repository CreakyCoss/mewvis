import {
  useState,
  useRef,
  useEffect,
  type PointerEvent,
  type CSSProperties,
} from "react";
import { MapPin, PersonStanding } from "lucide-react";
import type { AssetReader } from "../../contracts";
import type { EntityId, VisibleEntity } from "../../../editor/protocol";
import { Sprite, useAsset } from "../shared/Asset";

type Props = {
  map: VisibleEntity;
  entities: VisibleEntity[];
  assets: AssetReader;
  selected?: EntityId;
  select?: (e: VisibleEntity) => void;
  dragChanged?: (active: boolean) => void;
  move?: (e: VisibleEntity, x: number, y: number) => void;
};
type Drag = {
  target: VisibleEntity;
  x: number;
  y: number;
  startX: number;
  startY: number;
  active: boolean;
};
export function GridMap({
  map,
  entities,
  assets,
  selected,
  select,
  move,
  dragChanged,
}: Props) {
  const art = useAsset(assets, map.props.background);
  const width = Number(map.props.width) || 1,
    height = Number(map.props.height) || 1;
  const routes = entities.filter(
    (e) => e.parent === map.id && e.type === "grid.route",
  );
  const pieces = entities.filter(
    (e) =>
      (e.parent === map.id || routes.some((r) => r.id === e.parent)) &&
      e.type !== "grid.route",
  );
  const paths = routes.map((route) =>
    entities
      .filter((e) => e.parent === route.id && e.type === "grid.tile")
      .map((tile) => [
        Number(tile.state.x ?? tile.props.x) + 0.5,
        Number(tile.state.y ?? tile.props.y) + 0.5,
      ])
      .filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y))
      .map(([x, y]) => x + "," + y)
      .join(" "),
  );
  // Only an illustrated, read-only player may crop unoccupied rows. The
  // board itself keeps square cells, including the radius overlay and movement.
  const edge = pieces.reduce((padding, piece) => {
    const y = Number(piece.state.y ?? piece.props.y);
    return Number.isFinite(y) ? Math.min(padding, y, height - 1 - y) : padding;
  }, height / 4);
  const viewRows = height - 2 * Math.max(0, edge - 0.65);
  const selectedItem = pieces.find((p) => p.id === selected);
  const radius = Number(selectedItem?.props.radius ?? 0);
  const drag = useRef<Drag | undefined>(undefined),
    board = useRef<HTMLDivElement>(null);
  const [ghost, setGhost] = useState<Drag>();
  function moving(event: PointerEvent) {
    const d = drag.current;
    if (!d || !board.current) return;
    if (
      !d.active &&
      Math.hypot(event.clientX - d.startX, event.clientY - d.startY) < 5
    )
      return;
    const rect = board.current.getBoundingClientRect();
    d.x = Math.min(
      width - 1,
      Math.max(
        0,
        Math.floor((width * (event.clientX - rect.left)) / rect.width),
      ),
    );
    d.y = Math.min(
      height - 1,
      Math.max(
        0,
        Math.floor((height * (event.clientY - rect.top)) / rect.height),
      ),
    );
    d.active = true;
    setGhost({ ...d });
  }
  function end(cancel = false) {
    const d = drag.current;
    dragChanged?.(false);
    if (!cancel && d?.active) move?.(d.target, d.x, d.y);
    drag.current = undefined;
    setGhost(undefined);
  }
  useEffect(() => {
    const cancel = () => end(true);
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") cancel();
    };
    window.addEventListener("blur", cancel);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("blur", cancel);
      window.removeEventListener("keydown", escape);
      dragChanged?.(false);
    };
  }, []);
  return (
    <div
      className="gs-board-frame"
      data-painted={!!art || undefined}
      style={
        {
          "--art": art ? "url(" + art + ")" : "none",
          "--view-rows": viewRows,
        } as CSSProperties
      }
    >
      <div
        ref={board}
        className={"gs-board" + (art ? " with-art" : "")}
        aria-label={map.name}
        style={
          {
            aspectRatio: width + "/" + height,
            "--cols": width,
            "--rows": height,
          } as CSSProperties
        }
        onPointerMove={moving}
        onPointerUp={() => end()}
        onPointerCancel={() => end(true)}
      >
        {!!paths.length && (
          <svg
            className="gs-paths"
            viewBox={"0 0 " + width + " " + height}
            preserveAspectRatio="none"
            fill="none"
            aria-hidden
          >
            {paths.map((points, i) => (
              <g key={i} strokeLinejoin="round" strokeLinecap="round">
                <polyline
                  points={points}
                  stroke="#72482099"
                  strokeWidth=".44"
                />
                <polyline points={points} stroke="#e6c579" strokeWidth=".34" />
                <polyline
                  points={points}
                  stroke="#fff3c8"
                  strokeDasharray=".12 .15"
                  strokeWidth=".06"
                />
              </g>
            ))}
          </svg>
        )}
        {selectedItem &&
          radius > 0 &&
          width * height <= 5000 &&
          Array.from({ length: width * height }, (_, i) => {
            const x = i % width,
              y = Math.floor(i / width);
            const dx = Math.abs(
                x - Number(selectedItem.state.x ?? selectedItem.props.x),
              ),
              dy = Math.abs(
                y - Number(selectedItem.state.y ?? selectedItem.props.y),
              );
            return dx + dy <= radius ? (
              <span
                aria-hidden
                key={"cell-" + i}
                className="gs-range-cell"
                style={{
                  left: (x * 100) / width + "%",
                  top: (y * 100) / height + "%",
                }}
              />
            ) : null;
          })}
        {pieces.map((piece) => {
          const preview = ghost?.target.id === piece.id ? ghost : undefined;
          const x = Number(preview?.x ?? piece.state.x ?? piece.props.x),
            y = Number(preview?.y ?? piece.state.y ?? piece.props.y);
          if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
          const tile = piece.type === "grid.tile",
            sprite = !!piece.props.image;
          const active = piece.id === selected;
          const badge =
            piece.props.compact === true
              ? Object.values(piece.attrs).join(" / ")
              : "";
          const marker = String(piece.props.marker ?? piece.name);
          const dot = tile && !sprite && marker === "";
          return (
            <button
              type="button"
              key={typeof piece.id + ":" + piece.id}
              aria-pressed={active}
              aria-label={
                piece.name + " · 第 " + (x + 1) + " 列，第 " + (y + 1) + " 行"
              }
              title={piece.name + (badge ? " · " + badge : "")}
              data-count={badge || undefined}
              className={
                "gs-piece " +
                (tile ? "tile" : "actor") +
                (piece.state.route && !move ? " traveling" : "") +
                (dot ? " dot" : "") +
                (sprite ? " illustrated" : "") +
                (active ? " selected" : "") +
                (preview ? " dragging" : "")
              }
              style={{
                left: ((x + 0.5) * 100) / width + "%",
                top: ((y + 0.5) * 100) / height + "%",
                touchAction: move ? "none" : undefined,
              }}
              onPointerDown={(event) => {
                if (!move || event.button !== 0 || drag.current) return;
                if (piece.props.startRoute && !tile) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                dragChanged?.(true);
                drag.current = {
                  target: piece,
                  x,
                  y,
                  startX: event.clientX,
                  startY: event.clientY,
                  active: false,
                };
              }}
              onKeyDown={(e) => {
                if (!move || piece.props.startRoute) return;
                const dir: Record<string, number[]> = {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                };
                if (!dir[e.key]) return;
                e.preventDefault();
                const [dx, dy] = dir[e.key];
                if (
                  x + dx >= 0 &&
                  x + dx < width &&
                  y + dy >= 0 &&
                  y + dy < height
                )
                  move(piece, x + dx, y + dy);
              }}
              onClick={() => select?.(piece)}
            >
              {sprite ? (
                <Sprite reader={assets} fields={piece.props} />
              ) : dot ? null : tile ? (
                <MapPin aria-hidden />
              ) : (
                <PersonStanding aria-hidden />
              )}
              {!dot && <span>{marker}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
