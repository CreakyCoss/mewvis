import type { ComponentType } from "react";
import type { RuntimeEvent } from "../core/behaviors/contracts";
import type { ComponentRegistry } from "../core/components/registry";
import type { DragItem, NodeDrop } from "../core/components/types";
import type {
  EditorConfig,
  EditorDefinition,
  SceneTemplate,
} from "../core/definition";
import type { Control, Run } from "../core/runtime/session";
import type {
  BehaviorInstance,
  NumberAttribute,
  Scene,
  SceneNode,
  Value,
} from "../core/scene/model";

export interface RulePresetOption {
  rule: BehaviorInstance;
  nodeType: string;
  label: string;
  description: string;
  input?: {
    key: string;
    label?: string;
    apply?(rule: BehaviorInstance, value: Value): void;
  };
}

export interface EditorPageProps {
  config: EditorConfig;
  scene: Scene;
  selected: string;
  view?: SceneNode;
  preset: string;
  message: string;
  rulePresets: readonly RulePresetOption[];
  loadTemplate(template?: SceneTemplate): void;
  select(id: string): void;
  add(type: string, target?: NodeDrop): void;
  drop(item: DragItem, target: NodeDrop): void;
  change(edit: (node: SceneNode) => void): void;
  changeAttributes(edit: (attributes: NumberAttribute[]) => void): void;
  remove(): void;
}

export interface PreviewPageProps {
  run: Run;
  registry: ComponentRegistry;
  initialView?: string;
  play(control: Control): void;
  dispatch(event: RuntimeEvent): void;
  restart(): void;
}

export interface EditorRegistration {
  id: string;
  label: string;
  definition: EditorDefinition;
  rulePresets?: readonly RulePresetOption[];
  pages?: {
    Editor?: ComponentType<EditorPageProps>;
    Preview?: ComponentType<PreviewPageProps>;
  };
}
