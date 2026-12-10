import type { ComponentType } from "react";
import type { Field, SceneNode, Values } from "../scene/model";
import type { DragItem } from "./drag";

export interface CanvasProps {
  node: SceneNode;
  selected?: string;
  values?: Record<string, Values>;
  select?(id: string): void;
  drop?(item: DragItem, position: Readonly<Values>): void;
}

export interface CanvasDrop {
  viewId: string;
  position: Readonly<Values>;
}

export type NumberField = Extract<Field, { type: "number" }>;

export interface NumberFieldDisplay {
  min?: number;
  max?: number;
  offset?: number;
}

export interface CanvasPlacement {
  nodeTypes: readonly string[];
  resolve(view: SceneNode, position: Readonly<Values>): Values | undefined;
  initial?(view: SceneNode, parent: SceneNode): Values;
}

export interface CanvasDefinition {
  id: string;
  View: ComponentType<CanvasProps>;
  summary(view: SceneNode): string;
  hint: string;
  placement?: CanvasPlacement;
  numberField?(
    view: SceneNode,
    node: SceneNode,
    field: NumberField,
  ): NumberFieldDisplay | undefined;
}
