import type { ComponentType } from "react";
import type { Run } from "../runtime/session";
import type { Field, SceneNode, Values } from "../scene/model";

export type DragItem = { type: string } | { id: string };

export interface ComponentDefinition {
  type: string;
  label: string;
  description: string;
  fields: readonly Field[];
  editor?: ComponentEditor;
  preview?: ComponentPreview;
}

export interface ComponentEditorProps {
  node: SceneNode;
  selected?: string;
  values?: Record<string, Values>;
  select?(id: string): void;
  drop?(item: DragItem, position: Readonly<Values>): void;
}

export interface NodeDrop {
  viewId: string;
  position: Readonly<Values>;
}

export type NumberField = Extract<Field, { type: "number" }>;

export interface NumberFieldDisplay {
  min?: number;
  max?: number;
  offset?: number;
}

export interface ComponentPlacement {
  supports(view: SceneNode, parent: SceneNode, type: string): boolean;
  resolve(view: SceneNode, position: Readonly<Values>): Values | undefined;
  initial?(view: SceneNode, parent: SceneNode): Values;
}

export interface ComponentEditor {
  View: ComponentType<ComponentEditorProps>;
  summary(view: SceneNode): string;
  hint: string;
  placement?: ComponentPlacement;
  previewValues?(
    run: Run,
    values: Record<string, Values>,
  ): Record<string, Values>;
  numberField?(
    view: SceneNode,
    node: SceneNode,
    field: NumberField,
  ): NumberFieldDisplay | undefined;
}

export interface ComponentPreview {
  current(run: Run, view: SceneNode): SceneNode | undefined;
  View: ComponentType<{ node: SceneNode }>;
}
