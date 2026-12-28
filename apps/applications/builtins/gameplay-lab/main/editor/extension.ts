import type {
  Description,
  Entity,
  EntityId,
  Fields,
  Game,
  Node,
  Part,
  RuntimeEvent,
  Scene,
  Value,
} from "./protocol";
export type CheckContext = {
  game: Game;
  scene: Scene;
  node: Node;
  parent?: Node;
  fields: Fields;
  find(id: string): Node | undefined;
  parentOf(id: string): Node | undefined;
  props(node: Node): Fields;
  issue(code: string, message: string, key?: string): void;
};
export type EntityView = Readonly<Omit<Entity, "state" | "attrs" | "props">> & {
  readonly state: Readonly<Fields>;
  readonly props: Readonly<Fields>;
  readonly attrs: Readonly<Entity["attrs"]>;
};
export type ReadContext = {
  readonly self?: EntityView;
  readonly event: Readonly<RuntimeEvent>;
  readonly entities: readonly EntityView[];
  entity(subject?: Value): EntityView;
  find(id: EntityId): EntityView;
  read(value: Value): Value;
  number(value: Value): number;
  children(parent: Entity): EntityView[];
  supports(entity: Entity, capability: string): boolean;
  capability(entity: Entity, name: string): Fields;
};
export type WriteContext = ReadContext & {
  state(entity: Entity, patch: Fields): void;
  invoke(entity: Entity, capability: string, values: Fields): void;
  write(
    target: Value,
    value: Value,
    options?: { add?: boolean; clamp?: boolean },
  ): void;
  random(min: number, max: number): number;
  emit(
    type: string,
    fields?: Fields,
    actor?: Entity,
    target?: Entity,
    guard?: number,
  ): void;
  signal(name: string, game: boolean): void;
  report(text: string): void;
  schedule(args: Fields, cancel: boolean): void;
  spawn(args: Fields): void;
  transfer(item: Entity, from: Entity, to: Entity): void;
  destroy(item: Entity, reason: string): void;
  each(actions: Part[]): void;
  finish(outcome: string, message: string): void;
  enter(id: string, resume: boolean): void;
};
export type Definition = Description & {
  validate?(ctx: CheckContext): void;
  preflight?(ctx: ReadContext, args: Fields): void;
  validatePart?(
    args: Fields,
    issue: (code: string, message: string) => void,
  ): void;
  initialize?(ctx: WriteContext): void;
  active?(ctx: ReadContext): boolean;
  matches?(ctx: ReadContext, args: Fields): boolean;
  check?(ctx: ReadContext, args: Fields): boolean;
  query?(ctx: ReadContext, args: Fields): number;
  execute?(ctx: WriteContext, args: Fields): void;
  readCapability?: Record<string, (ctx: ReadContext, entity: Entity) => Fields>;
  writeCapability?: Record<
    string,
    (ctx: WriteContext, entity: Entity, data: Fields) => void
  >;
};
export type LogicModule = {
  id: string;
  major: number;
  requires: Record<string, number>;
  definitions: Definition[];
};
export function ensure(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
export function compare(a: Value, op: Value, b: Value) {
  if (op === "eq" || op === "ne" || op === "neq")
    return op === "eq" ? a === b : a !== b;
  ensure(typeof a === "number" && typeof b === "number", "比较对象必须是数值");
  switch (op) {
    case "lt":
      return a < b;
    case "lte":
      return a <= b;
    case "gt":
      return a > b;
    case "gte":
      return a >= b;
    default:
      throw new Error("不支持的比较方式");
  }
}
export function referenceId(value: Value, kind: string) {
  ensure(
    value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      value.ref === kind &&
      typeof value.id === "string",
    "需要 " + kind + " 引用",
  );
  return value.id;
}
