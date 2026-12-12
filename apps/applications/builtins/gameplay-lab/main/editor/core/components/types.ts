import type { ComponentType } from "react";
import type { RuntimeEvent } from "../behaviors/contracts";
import type { Control, Run } from "../runtime/session";
import type { Field, SceneNode, Values } from "../scene/model";

export type DragItem = { type: string } | { id: string };

export type ComponentIcon = ComponentType<{
  size: number;
  strokeWidth: number;
  "aria-hidden": true;
}>;

export interface ComponentDrag {
  start(data: DataTransfer, item: DragItem): void;
  accepts(data: DataTransfer): boolean;
  read(data: DataTransfer): DragItem | undefined;
}

export interface ComponentDefinition {
  type: string;
  label: string;
  description: string;
  fields: readonly Field[];
  icon?(values: Readonly<Values>): ComponentIcon;
  collapsedByDefault?: boolean;
  editor?: ComponentEditor;
  preview?: ComponentPreview;
}

export interface ComponentEditorProps {
  node: SceneNode;
  selected?: string;
  values?: Record<string, Values>;
  playback?: { run: Run; actions: Control[] };
  iconFor?(node: SceneNode): ComponentIcon;
  select?(id: string): void;
  drag?: ComponentDrag;
  dispatch?(event: RuntimeEvent): void;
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
  View: ComponentType<{
    node: SceneNode;
    iconFor?(node: SceneNode): ComponentIcon;
    dispatch(event: RuntimeEvent): void;
  }>;
}
