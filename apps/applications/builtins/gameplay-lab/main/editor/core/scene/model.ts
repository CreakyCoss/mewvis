export type Value = number | string | boolean;
export type Values = Record<string, Value>;

interface FieldBase {
  key: string;
  label: string;
}

export type Field = FieldBase &
  (
    | { type: "number"; default: number; min: number; max: number }
    | { type: "text"; default: string; multiline?: boolean }
    | { type: "select"; default: string; options: Record<string, string> }
    | {
        type: "reference";
        default: "";
        nodeType?: string;
        scope?: string;
        directChildren?: boolean;
      }
    | {
        type: "attribute";
        default: "";
        search?: { scope?: string; when?: { key: string; value: Value } };
        target?: { key: string; when: { key: string; value: Value } };
      }
    | { type: "property"; default: string; valueType: "reference" }
  );

export interface RulePart {
  type: string;
  props: Values;
}

export interface BehaviorInstance {
  id: string;
  event: RulePart;
  conditions: RulePart[];
  action: RulePart;
}

export function createRule(
  { event, conditions, action }: Omit<BehaviorInstance, "id">,
  id: string = crypto.randomUUID(),
): BehaviorInstance {
  return { id, ...structuredClone({ event, conditions, action }) };
}

export interface NumberAttribute {
  id: string;
  label: string;
  initial: number;
  min: number;
  max: number;
}

export interface SceneNode {
  id: string;
  type: string;
  name: string;
  props: Values;
  attributes: Record<string, number>;
  behaviors: BehaviorInstance[];
  children: SceneNode[];
}

export interface Scene {
  version: 1;
  attributes: NumberAttribute[];
  root: SceneNode;
}

export interface Point {
  x: number;
  y: number;
}

export const defaults = (fields: readonly Field[]): Values =>
  Object.fromEntries(fields.map(({ key, default: value }) => [key, value]));

export function acceptsFieldValue(field: Field, value: Value) {
  if (field.type === "number") {
    return (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= field.min &&
      value <= field.max
    );
  }
  if (field.type === "select") {
    return typeof value === "string" && Object.hasOwn(field.options, value);
  }
  return typeof value === "string";
}

export function descendants(node: SceneNode): SceneNode[] {
  return [node, ...node.children.flatMap(descendants)];
}

export function pathTo(node: SceneNode, id: string): SceneNode[] {
  if (node.id === id) return [node];
  for (const child of node.children) {
    const path = pathTo(child, id);
    if (path.length) return [node, ...path];
  }
  return [];
}

export const findNode = (scene: Scene, id: string) =>
  pathTo(scene.root, id).at(-1);

export const number = (props: Values, key: string) => Number(props[key] ?? 0);

export const string = (props: Values, key: string) => String(props[key] ?? "");

export const position = (props: Values): Point => ({
  x: number(props, "x"),
  y: number(props, "y"),
});

export function within(scene: Scene, id: string, type: string) {
  return pathTo(scene.root, id)
    .reverse()
    .find((node) => node.type === type);
}
