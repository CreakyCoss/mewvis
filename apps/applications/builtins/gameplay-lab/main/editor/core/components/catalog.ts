import { defaults, type SceneNode, type Values } from "../scene/model";
import { canContain, type ComponentRegistry } from "./registry";

export interface NodeOptions {
  id?: string;
  name?: string;
  props?: Values;
  children?: SceneNode[];
  attributes?: SceneNode["attributes"];
  behaviors?: SceneNode["behaviors"];
}

export function createNode(
  registry: ComponentRegistry,
  type: string,
  options: NodeOptions = {},
): SceneNode {
  const definition = registry.components[type];
  if (!definition) throw new Error(`未知的组件类型：${type}`);

  const children = options.children ?? [];
  for (const child of children) {
    if (!canContain(type, child.type, registry)) {
      throw new Error(`组件 ${child.type} 无法添加到 ${type} 下`);
    }
  }

  return {
    id: options.id ?? crypto.randomUUID(),
    type,
    name: options.name ?? definition.label,
    props: { ...defaults(definition.fields), ...options.props },
    attributes: options.attributes ?? {},
    behaviors: options.behaviors ?? [],
    children,
  };
}
