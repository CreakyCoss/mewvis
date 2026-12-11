import type { DragItem } from "../../core/components/types";

const format = "application/x-mewvis-scene-node";

export function startDrag(data: DataTransfer, item: DragItem) {
  data.setData(format, JSON.stringify(item));
  data.effectAllowed = "id" in item ? "move" : "copy";
}

export const isNodeDrag = (data: DataTransfer) => data.types.includes(format);

export function readDrag(data: DataTransfer): DragItem | undefined {
  try {
    const item = JSON.parse(data.getData(format));
    if (typeof item?.id === "string") return { id: item.id };
    if (typeof item?.type === "string") return { type: item.type };
  } catch {
    return;
  }
}
