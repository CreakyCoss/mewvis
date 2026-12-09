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
    | { type: "reference"; default: ""; nodeType: string; scope?: string }
  );

export interface BehaviorInstance {
  type: string;
  props: Values;
}

export interface SceneNode {
  id: string;
  type: string;
  name: string;
  props: Values;
  behaviors: BehaviorInstance[];
  children: SceneNode[];
}

export interface Scene {
  version: 1;
  root: SceneNode;
}

export interface Point {
  x: number;
  y: number;
}

export const defaults = (fields: readonly Field[]): Values =>
  Object.fromEntries(fields.map(({ key, default: value }) => [key, value]));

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

export function inGrid(grid: SceneNode, point: Point) {
  return (
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < number(grid.props, "width") &&
    point.y < number(grid.props, "height")
  );
}
