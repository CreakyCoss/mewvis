import type { Field, Point, Scene, SceneNode, Values } from "../scene/model";

export interface RuntimeEvent {
  type: string;
  actorId?: string;
  targetId?: string;
  recipient?: { nodeId: string; ruleId: string };
  data?: Readonly<Values>;
}

export interface NumberReading {
  label: string;
  value: number;
  min: number;
  max: number;
}

export interface RuleContext {
  scene: Readonly<Scene>;
  owner: Readonly<SceneNode>;
  event: Readonly<RuntimeEvent>;
  readNumber(nodeId: string, attributeId: string): NumberReading | undefined;
  readPosition(nodeId: string): Readonly<Point> | undefined;
  routeIndex(nodeId: string, routeId: string): number | undefined;
}

export interface RunResult {
  outcome: "success" | "failure";
  message: string;
}

export interface ActionContext extends RuleContext {
  writeNumber(
    nodeId: string,
    attributeId: string,
    value: number,
  ): number | undefined;
  move(nodeId: string, to: Point, route?: { id: string; index: number }): void;
  selectChild(containerId: string, childId: string): boolean;
  randomInteger(min: number, max: number): number;
  emit(event: RuntimeEvent): void;
  report(message: string): void;
  finish(result: RunResult): void;
}

export interface PartDefinition {
  id: string;
  label: string;
  fields: readonly Field[];
}

export interface EventDefinition extends PartDefinition {
  kind: "event";
  matches(context: RuleContext, props: Readonly<Values>): boolean;
  control?(
    owner: Readonly<SceneNode>,
    props: Readonly<Values>,
  ): { label: string; event: RuntimeEvent };
}

export interface ConditionDefinition extends PartDefinition {
  kind: "condition";
  test(context: RuleContext, props: Readonly<Values>): boolean;
}

export interface ActionDefinition extends PartDefinition {
  kind: "action";
  ready(context: RuleContext, props: Readonly<Values>): boolean;
  execute(context: ActionContext, props: Readonly<Values>): void;
}

export type BehaviorItem =
  EventDefinition | ConditionDefinition | ActionDefinition;
