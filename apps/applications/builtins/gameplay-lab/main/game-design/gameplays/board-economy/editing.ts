import { BOARD_TILE_LIMIT, type BoardModel, type BoardTile } from "./model";

export type BoardPlacement =
  { kind: "insert"; tile: BoardTile } | { kind: "move"; tileId: string };

export function canPlaceBoardTile(
  model: BoardModel,
  placement: BoardPlacement,
  afterId: string,
) {
  const { tiles } = model;
  if (tiles[0]?.type !== "start") return false;
  const after = tiles.findIndex((tile) => tile.id === afterId);
  if (after < 0) return false;
  if (placement.kind === "insert")
    return (
      tiles.length < BOARD_TILE_LIMIT &&
      placement.tile.type !== "start" &&
      !tiles.some((tile) => tile.id === placement.tile.id)
    );
  const from = tiles.findIndex((tile) => tile.id === placement.tileId);
  return (
    from > 0 &&
    tiles[from].type !== "start" &&
    after !== from &&
    after !== from - 1
  );
}

export function placeBoardTile(
  draft: BoardModel,
  placement: BoardPlacement,
  afterId: string,
) {
  if (!canPlaceBoardTile(draft, placement, afterId)) return;
  const { tiles } = draft;
  const tile =
    placement.kind === "insert"
      ? { ...placement.tile }
      : tiles.splice(
          tiles.findIndex(({ id }) => id === placement.tileId),
          1,
        )[0];
  tiles.splice(tiles.findIndex(({ id }) => id === afterId) + 1, 0, tile);
}
