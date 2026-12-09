import type { Point, SceneNode, Values } from "../scene/model";
import type { DragItem } from "./drag";

export interface CanvasProps {
  node: SceneNode;
  selected?: string;
  values?: Record<string, Values>;
  select?(id: string): void;
  drop?(item: DragItem, point: Point): void;
}
