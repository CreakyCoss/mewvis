import type {
  Diagnostic,
  Fields,
  Game,
  Node,
  Part,
  Rule,
  Scalar,
  Value,
} from "./model";
export type EntityId = string | number;
export type Identity =
  { kind: "node"; id: string } | { kind: "instance"; id: number };
export function identity(id: EntityId): Identity {
  return typeof id === "number"
    ? { kind: "instance", id }
    : { kind: "node", id };
}
export type Entity = {
  id: EntityId;
  parent?: EntityId;
  type: string;
  name: string;
  prototypeId?: string;
  origin?: string;
  props: Fields;
  attrs: Record<string, Scalar>;
  state: Fields;
  order: number;
};
export type RuntimeEvent = {
  type: string;
  domain: "game" | "scene";
  actor?: EntityId;
  target?: EntityId;
  data: Fields;
  guard?: { owner: EntityId; sequence: number };
};
export type Task = {
  key: string;
  subject?: EntityId;
  sequence: number;
  due?: number;
  interval?: number;
  on?: Part;
  remaining: number | "forever";
};
export type SceneState = {
  id: string;
  generation: number;
  entities: Entity[];
  tick: number;
  tasks: Task[];
  nextInstance: number;
  nextOrder: number;
};
export type Outcome = { outcome: string; message: string };
export type Run = {
  runId: string;
  revision: number;
  sceneId: string;
  scenes: SceneState[];
  globals: Record<string, Scalar>;
  tick: number;
  tasks: Task[];
  nextSequence: number;
  rng: number;
  result?: Outcome;
};
export type Stamp = {
  runId: string;
  revision: number;
  sceneId: string;
  generation: number;
};
export type CommandKey = {
  ruleId: string;
  prototypeId?: string;
  owner: Identity;
};
export type PlayerInput = Stamp &
  CommandKey & { args: Fields; targets?: Identity[] };
export type Command = {
  input: PlayerInput;
  label: string;
  disabled?: string;
  manual: boolean;
};
export type Options = {
  stamp: Stamp;
  candidates: Identity[];
  min: number;
  max: number;
  mode: string;
};
export type VisibleEntity = Omit<Entity, "origin"> & {
  capabilities?: string[];
};
export type Projection = Stamp & {
  name: string;
  tick: number;
  sceneTick: number;
  globals: Record<string, Scalar>;
  entities: VisibleEntity[];
  result?: Outcome;
  labels: Record<string, string>;
};
export type Draw = { source: string; min: number; max: number; value: number };
export type Change = {
  source: string;
  sceneId?: string;
  rule?: import("./model").EditTarget;
  origin?: string;
  kind: string;
  subject?: EntityId;
  key?: string;
  before?: Value;
  after?: Value;
};
export type Trace = {
  kind: "start" | "step" | "tick";
  tick: number;
  sceneId: string;
  draws: Draw[];
  reports: string[];
  changes: Change[];
  events: string[];
  selected: Identity[];
};
export type StepResult = {
  ok: boolean;
  run: Run;
  records: Trace[];
  completed: number;
  error?: Diagnostic;
};
export type Lookup<T> = { get: (key: string) => T | undefined };
export type CompiledGame = { game: Game; plans: Lookup<ScenePlan> };
export type SourceRule = { rule: Rule; prototypeId?: string };
export type ScenePlan = {
  nodes: { node: Node; parent?: string }[];
  listeners: Lookup<SourceRule[]>;
};
