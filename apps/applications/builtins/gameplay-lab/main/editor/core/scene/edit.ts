import { createNode } from "../components/catalog";
import {
  canContain,
  editorForNode,
  type ComponentRegistry,
} from "../components/registry";
import type { NodeDrop } from "../components/types";
import {
  descendants,
  findNode,
  pathTo,
  type Scene,
  type SceneNode,
} from "./model";

export function containingView(
  scene: Scene,
  nodeId: string,
  registry: ComponentRegistry,
) {
  return pathTo(scene.root, nodeId)
    .reverse()
    .find((node) => editorForNode(registry, node));
}

export function editableView(
  scene: Scene,
  selected: string,
  registry: ComponentRegistry,
) {
  return (
    containingView(scene, selected, registry) ??
    descendants(scene.root).find((node) => editorForNode(registry, node))
  );
}

export function parentFor(
  scene: Scene,
  selected: string,
  type: string,
  registry: ComponentRegistry,
) {
  return pathTo(scene.root, selected)
    .reverse()
    .find((node) => canContain(node.type, type, registry));
}

export function placementFor(
  registry: ComponentRegistry,
  view: SceneNode,
  parent: SceneNode,
  type: string,
) {
  const placement = editorForNode(registry, view)?.placement;
  return placement?.supports(view, parent, type) ? placement : undefined;
}

function dropProps(
  registry: ComponentRegistry,
  view: SceneNode | undefined,
  parent: SceneNode,
  type: string,
  { viewId, position }: NodeDrop,
) {
  if (view?.id !== viewId) return;
  return placementFor(registry, view, parent, type)?.resolve(view, position);
}

export function addNode(
  scene: Scene,
  selected: string,
  type: string,
  registry: ComponentRegistry,
  drop?: NodeDrop,
  id?: string,
) {
  const parent = parentFor(scene, selected, type, registry);
  if (!parent) return;
  const view = containingView(scene, parent.id, registry);
  const props = drop
    ? dropProps(registry, view, parent, type, drop)
    : view &&
      placementFor(registry, view, parent, type)?.initial?.(view, parent);
  if (drop && !props) return;
  const node = createNode(registry, type, { id, props });
  parent.children.push(node);
  return node.id;
}

export function moveNode(
  scene: Scene,
  id: string,
  registry: ComponentRegistry,
  drop: NodeDrop,
) {
  const path = pathTo(scene.root, id);
  const node = path.at(-1);
  const parent = path.at(-2);
  if (!node || !parent || !canContain(parent.type, node.type, registry))
    return false;
  const view = containingView(scene, parent.id, registry);
  const props = dropProps(registry, view, parent, node.type, drop);
  if (!props) return false;
  Object.assign(node.props, props);
  return true;
}

export function removeNode(scene: Scene, id: string) {
  const parent = pathTo(scene.root, id).at(-2);
  if (!parent) return;
  parent.children = parent.children.filter((child) => child.id !== id);
  return parent.id;
}

export function editNode(
  scene: Scene,
  id: string,
  change: (node: SceneNode) => void,
) {
  const node = findNode(scene, id);
  if (!node) return false;
  change(node);
  return true;
}
