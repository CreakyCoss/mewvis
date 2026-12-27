import type { ComponentDrag, DragItem } from "../core/components/types";

const format = "application/x-mewvis-scene-node";

function startDrag(data: DataTransfer, item: DragItem) {
  data.setData(format, JSON.stringify(item));
  data.effectAllowed = "id" in item ? "move" : "copy";
}

const isNodeDrag = (data: DataTransfer) => data.types.includes(format);

function readDrag(data: DataTransfer): DragItem | undefined {
  try {
    const item = JSON.parse(data.getData(format));
    if (typeof item?.id === "string") return { id: item.id };
    if (typeof item?.type === "string") return { type: item.type };
  } catch {
    return;
  }
}

export const nodeDrag: ComponentDrag = {
  start: startDrag,
  accepts: isNodeDrag,
  read: readDrag,
};
