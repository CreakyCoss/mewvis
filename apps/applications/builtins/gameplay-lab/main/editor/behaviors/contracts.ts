import type { Field, Scene, SceneNode, Values } from "../scene/model";

export interface Control {
  id: string;
  label: string;
  disabled?: boolean;
}

export interface MoveEvent {
  actor: SceneNode;
  destination: SceneNode;
  action: "roll" | "march";
}

export interface BehaviorContext {
  scene: Scene;
  node: SceneNode;
  props: Values;
  values(node: SceneNode): Values;
  report(message: string): void;
}

export interface BehaviorDefinition {
  label: string;
  accepts: string;
  fields: readonly Field[];
  initialize?(ctx: BehaviorContext): void;
  controls?(ctx: BehaviorContext): Control[];
  act?(
    ctx: BehaviorContext,
    action: string,
    random: () => number,
  ): MoveEvent | void;
  afterMove?(ctx: BehaviorContext, event: MoveEvent): void;
}
