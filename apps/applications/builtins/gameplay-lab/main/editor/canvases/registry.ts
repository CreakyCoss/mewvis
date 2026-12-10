import { components } from "../components/catalog";
import type { SceneNode } from "../scene/model";
import type { CanvasDefinition } from "./types";

export type CanvasRegistry = Readonly<
  Record<string, CanvasDefinition | undefined>
>;

export function createCanvasRegistry(
  definitions: readonly CanvasDefinition[],
): CanvasRegistry {
  const registry: Record<string, CanvasDefinition> = Object.create(null);
  for (const definition of definitions) {
    if (!definition.id || Object.hasOwn(registry, definition.id)) {
      throw new Error(`画布标识重复或为空：${definition.id}`);
    }
    registry[definition.id] = definition;
  }
  return Object.freeze(registry);
}

export function canvasForNode(registry: CanvasRegistry, node: SceneNode) {
  const id = components[node.type]?.canvas;
  return id ? registry[id] : undefined;
}

export function placementFor(
  registry: CanvasRegistry,
  view: SceneNode,
  type: string,
) {
  const placement = canvasForNode(registry, view)?.placement;
  return placement?.nodeTypes.includes(type) ? placement : undefined;
}
