import type { SceneNode } from "../scene/model";
import { actor } from "./items/actor";
import { choice } from "./items/choice";
import { grid } from "./items/grid";
import { passage } from "./items/passage";
import { route } from "./items/route";
import { scene } from "./items/scene";
import { story } from "./items/story";
import { tile } from "./items/tile";
import type { ComponentDefinition } from "./types";

export interface ComponentEntry {
  component: ComponentDefinition;
  children?: readonly ComponentEntry[];
}

export interface ComponentRegistry {
  components: Readonly<Record<string, ComponentDefinition | undefined>>;
  childrenByType: Readonly<Record<string, readonly string[] | undefined>>;
}

export function createComponentRegistry(
  root: ComponentEntry,
): ComponentRegistry {
  const components: Record<string, ComponentDefinition> = Object.create(null);
  const childrenByType: Record<string, readonly string[]> = Object.create(null);
  const entries = new Map<string, ComponentEntry>();
  const ancestors = new Set<string>();

  function visit(entry: ComponentEntry) {
    const { component, children = [] } = entry;
    const { type } = component;
    if (ancestors.has(type)) throw new Error(`组件包含关系存在循环：${type}`);
    const registered = entries.get(type);
    if (registered === entry) return;
    if (!type || registered) throw new Error(`组件类型重复或为空：${type}`);

    entries.set(type, entry);
    components[type] = component;
    childrenByType[type] = Object.freeze(
      children.map(({ component }) => component.type),
    );
    ancestors.add(type);
    children.forEach(visit);
    ancestors.delete(type);
  }

  visit(root);
  return {
    components: Object.freeze(components),
    childrenByType: Object.freeze(childrenByType),
  };
}

const tileEntry = { component: tile };

export const componentTree: ComponentEntry = {
  component: scene,
  children: [
    {
      component: grid,
      children: [
        { component: route, children: [tileEntry] },
        tileEntry,
        { component: actor },
      ],
    },
    {
      component: story,
      children: [{ component: passage, children: [{ component: choice }] }],
    },
  ],
};

export const componentRegistry = createComponentRegistry(componentTree);

export function canContain(
  parentType: string,
  childType: string,
  registry = componentRegistry,
) {
  return registry.childrenByType[parentType]?.includes(childType) ?? false;
}

export function editorForNode(registry: ComponentRegistry, node: SceneNode) {
  return registry.components[node.type]?.editor;
}
