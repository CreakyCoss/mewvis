import type { BehaviorItem } from "./behaviors/contracts";
import { createRegistry, type BehaviorRegistry } from "./behaviors/registry";
import { createNode, type NodeOptions } from "./components/catalog";
import {
  createComponentRegistry,
  type ComponentEntry,
  type ComponentRegistry,
} from "./components/registry";
import type { NumberAttribute, Scene, SceneNode } from "./scene/model";

export interface EditorDefinition {
  componentTree: ComponentEntry;
  behaviorItems: readonly BehaviorItem[];
}

export interface EditorConfig {
  components: ComponentRegistry;
  behaviors: BehaviorRegistry;
  createNode(type: string, options?: NodeOptions): SceneNode;
  createScene(
    name: string,
    children?: SceneNode[],
    attributes?: NumberAttribute[],
  ): Scene;
}

export function createEditorConfig(definition: EditorDefinition): EditorConfig {
  const components = createComponentRegistry(definition.componentTree);
  const behaviors = createRegistry(definition.behaviorItems);

  return {
    components,
    behaviors,
    createNode: (type, options) => createNode(components, type, options),
    createScene: (name, children = [], attributes = []) => ({
      version: 1,
      attributes,
      root: createNode(components, components.rootType, {
        id: "root",
        name,
        children,
      }),
    }),
  };
}
