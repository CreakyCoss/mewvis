import { Flag, Plus, Trees, Warehouse, Waves } from "lucide-react";
import type { CSSProperties, DragEvent, Ref } from "react";
import {
  canPlaceBoardTile,
  type BoardPlacement,
} from "../../../game-design/gameplays/board-economy/editing";
import {
  boardTileNames,
  type BoardModel,
} from "../../../game-design/gameplays/board-economy/model";
import {
  boardCanvasGap,
  boardCanvasTileHeight,
  boardCanvasTileWidth,
  boardPositions,
} from "./board-layout";

const tileIcons = { start: Flag, property: Warehouse, rest: Trees };
const number = (value: number) => value.toLocaleString("zh-CN");

export function BoardMapEditor({
  model,
  selectedId,
  scale,
  pan,
  placement,
  mapRef,
  select,
  startDrag,
  cancelDrag,
  dragOver,
  drop,
  place,
}: {
  model: BoardModel;
  selectedId: string | undefined;
  scale: number;
  pan: boolean;
  placement: BoardPlacement | null;
  mapRef: Ref<HTMLDivElement>;
  select(id: string): void;
  startDrag(
    event: DragEvent<HTMLButtonElement>,
    placement: BoardPlacement,
  ): void;
  cancelDrag(): void;
  dragOver(event: DragEvent<HTMLButtonElement>): void;
  drop(event: DragEvent<HTMLButtonElement>, after: string): void;
  place(after: string): void;
}) {
  const { side, positions } = boardPositions(model.tiles.length);
  return (
    <div
      ref={mapRef}
      className="economy-edit-map"
      role="group"
      aria-label="环形棋盘编辑图"
      style={
        {
          "--editor-side": side,
          "--editor-gap": `${boardCanvasGap}px`,
          "--editor-tile-width": `${boardCanvasTileWidth}px`,
          "--editor-tile-height": `${boardCanvasTileHeight}px`,
          "--editor-scale": scale,
          zoom: scale,
        } as CSSProperties
      }
    >
      {positions.length > 1 && (
        <div className="economy-edit-route" aria-hidden="true" />
      )}
      {side >= 3 && (
        <div className="economy-edit-map-center" aria-hidden="true">
          <Waves size={20} />
          <span>顺时针行进</span>
        </div>
      )}
      {model.tiles.map((tile, index) => {
        const { row, column } = positions[index];
        const direction =
          row === 1 && column < side
            ? "right"
            : column === side && row < side
              ? "down"
              : row === side && column > 1
                ? "left"
                : "up";
        const Icon = tileIcons[tile.type];
        const movable =
          !pan &&
          index > 0 &&
          tile.type !== "start" &&
          model.tiles[0].type === "start";
        return (
          <div
            key={tile.id}
            className="economy-edit-space"
            style={{ gridRow: row, gridColumn: column }}
          >
            <button
              type="button"
              className="economy-edit-tile"
              data-tile-id={tile.id}
              data-type={tile.type}
              aria-pressed={selectedId === tile.id}
              aria-label={`地块 ${index + 1}：${tile.name || "未命名地块"}，${boardTileNames[tile.type]}${tile.type === "property" ? `，价格 ${tile.price}，租金 ${tile.rent}` : ""}`}
              draggable={movable}
              onDragStart={(event) => {
                if (movable)
                  startDrag(event, { kind: "move", tileId: tile.id });
              }}
              onDragEnd={cancelDrag}
              onClick={() => {
                if (!pan) select(tile.id);
              }}
            >
              <span className="economy-edit-tile-meta">
                <span>第 {index + 1} 格</span>
                <Icon size={15} aria-hidden="true" />
              </span>
              <strong>{tile.name || "未命名地块"}</strong>
              <span className="economy-edit-tile-values">
                {tile.type === "property" ? (
                  <>
                    <span>售 {number(tile.price)}</span>
                    <span>租 {number(tile.rent)}</span>
                  </>
                ) : tile.type === "start" ? (
                  `起点 +${number(model.rules.salary)}`
                ) : (
                  "休息地"
                )}
              </span>
            </button>
            {placement && canPlaceBoardTile(model, placement, tile.id) && (
              <button
                className="economy-edit-insert"
                type="button"
                data-direction={direction}
                aria-label={`插入到第 ${index + 1} 格后`}
                onClick={() => place(tile.id)}
                onDragOver={dragOver}
                onDragLeave={(event) => delete event.currentTarget.dataset.over}
                onDrop={(event) => drop(event, tile.id)}
              >
                <Plus size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
