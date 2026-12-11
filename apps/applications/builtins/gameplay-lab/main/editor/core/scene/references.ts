import {
  descendants,
  within,
  type Field,
  type Scene,
  type SceneNode,
} from "./model";

export function referenceTargets(
  scene: Scene,
  owner: SceneNode,
  field: Extract<Field, { type: "reference" }>,
) {
  const scope = field.scope ? within(scene, owner.id, field.scope) : scene.root;
  if (!scope) return [];
  const candidates = field.directChildren ? scope.children : descendants(scope);
  return candidates.filter(
    ({ type }) => !field.nodeType || type === field.nodeType,
  );
}
