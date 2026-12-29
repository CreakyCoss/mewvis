/** Half-open range, including overscan. Clamp stale scroll offsets after filtering. */
export function virtualWindow(count: number, itemHeight: number, viewport: number, offset: number, overscan: number) {
  if (!Number.isFinite(itemHeight) || itemHeight <= 0) throw new RangeError("itemHeight must be positive.");
  const height = count * itemHeight;
  const buffer = Math.max(0, Math.trunc(overscan));
  const top = Math.max(0, Math.min(offset, height - viewport));
  return {
    start: Math.max(0, Math.floor(top / itemHeight) - buffer),
    end: Math.min(count, Math.ceil((top + viewport) / itemHeight) + buffer),
    height,
  };
}
