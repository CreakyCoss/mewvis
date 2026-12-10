import {
  canvasForNode,
  placementFor,
  type CanvasRegistry,
} from "../canvases/registry";
import type { CanvasDrop } from "../canvases/types";
import { components, createNode } from "../components/catalog";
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
  registry: CanvasRegistry,
) {
  return pathTo(scene.root, nodeId)
    .reverse()
    .find((node) => canvasForNode(registry, node));
}

export function editableView(
  scene: Scene,
  selected: string,
  registry: CanvasRegistry,
) {
  return (
    containingView(scene, selected, registry) ??
    descendants(scene.root).find((node) => canvasForNode(registry, node))
  );
}

export function parentFor(scene: Scene, selected: string, type: string) {
  return pathTo(scene.root, selected)
    .reverse()
    .find((node) => components[node.type].children.includes(type));
}

function dropProps(
  registry: CanvasRegistry,
  view: SceneNode | undefined,
  type: string,
  { viewId, position }: CanvasDrop,
) {
  if (view?.id !== viewId) return;
  return placementFor(registry, view, type)?.resolve(view, position);
}

export function addNode(
  scene: Scene,
  selected: string,
  type: string,
  registry: CanvasRegistry,
  drop?: CanvasDrop,
) {
  const parent = parentFor(scene, selected, type);
  if (!parent) return;
  const view = containingView(scene, parent.id, registry);
  const props = drop
    ? dropProps(registry, view, type, drop)
    : view && placementFor(registry, view, type)?.initial?.(view, parent);
  if (drop && !props) return;
  const node = createNode(type, { props });
  parent.children.push(node);
  return node.id;
}

export function moveNode(
  scene: Scene,
  id: string,
  registry: CanvasRegistry,
  drop: CanvasDrop,
) {
  const path = pathTo(scene.root, id);
  const node = path.at(-1);
  const parent = path.at(-2);
  if (!node || !parent) return false;
  const view = containingView(scene, parent.id, registry);
  const props = dropProps(registry, view, node.type, drop);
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
  if (node) change(node);
}
