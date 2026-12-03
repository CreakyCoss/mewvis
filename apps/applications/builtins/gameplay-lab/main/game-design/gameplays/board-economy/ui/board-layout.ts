export const boardCanvasTileWidth = 128;
export const boardCanvasTileHeight = 88;
export const boardCanvasGap = 16;

export function boardPositions(count: number) {
  const edge = Math.ceil(count / 4),
    side = edge + 1,
    perimeter = edge * 4;
  return {
    side,
    positions: Array.from({ length: count }, (_, i) => {
      const at = Math.floor((i * perimeter) / count);
      return at < edge
        ? { row: 1, column: at + 1 }
        : at < 2 * edge
          ? { row: at - edge + 1, column: side }
          : at < 3 * edge
            ? { row: side, column: side - (at - 2 * edge) }
            : { row: side - (at - 3 * edge), column: 1 };
    }),
  };
}
