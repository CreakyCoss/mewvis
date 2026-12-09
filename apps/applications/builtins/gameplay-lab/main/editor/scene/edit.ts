import { components, createNode } from "../components/catalog";
import {
  descendants,
  findNode,
  inGrid,
  pathTo,
  type Point,
  type Scene,
  type SceneNode,
} from "./model";

export function editableView(scene: Scene, selected: string) {
  return (
    pathTo(scene.root, selected)
      .reverse()
      .find(({ type }) => components[type].canvas) ??
    descendants(scene.root).find(({ type }) => components[type].canvas)
  );
}

export function parentFor(scene: Scene, selected: string, type: string) {
  return pathTo(scene.root, selected)
    .reverse()
    .find((node) => components[node.type].children.includes(type));
}

function fits(
  parent: SceneNode,
  view: SceneNode | undefined,
  type: string,
  point: Point,
) {
  if (!view || components[view.type].canvas !== components[type].placement)
    return false;
  if (!descendants(view).some(({ id }) => id === parent.id)) return false;
  return components[view.type].canvas !== "grid" || inGrid(view, point);
}

export function addNode(
  scene: Scene,
  selected: string,
  type: string,
  point?: Point,
) {
  const parent = parentFor(scene, selected, type);
  if (!parent) return;
  const view = editableView(scene, parent.id);
  if (point && !fits(parent, view, type, point)) return;
  const node = createNode(type);
  if (point) Object.assign(node.props, point);
  else if (components[type].placement === "graph") {
    node.props.x = 24 + (parent.children.length % 3) * 204;
    node.props.y = 32 + Math.floor(parent.children.length / 3) * 132;
  }
  parent.children.push(node);
  return node.id;
}

export function moveNode(
  scene: Scene,
  selected: string,
  id: string,
  point: Point,
) {
  const path = pathTo(scene.root, id);
  const node = path.at(-1);
  const parent = path.at(-2);
  if (
    !node ||
    !parent ||
    !fits(parent, editableView(scene, selected), node.type, point)
  )
    return false;
  Object.assign(node.props, point);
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
