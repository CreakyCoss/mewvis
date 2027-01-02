import {
  byId,
  isObject,
  nodes,
  type Attribute,
  type AuthorField,
  type EditCommand,
  type EditTarget,
  type Game,
  type Scene,
  type Value,
} from "../../../editor/protocol";
export type Field = {
  id: string;
  label: string;
  key?: string;
  group?: string;
  help?: string;
  value?: Value;
  def?: Attribute;
  target: EditTarget;
  command?: (value: Value) => EditCommand;
};
export function resolve(v: Value, game: Game, scene: Scene) {
  if (isObject(v) && v.ref === "param")
    return byId(
      v.scope === "game" ? game.parameters : scene.parameters,
      String(v.id),
    )?.value;
  return v;
}
export function readField(
  game: Game,
  scene: Scene,
  field: AuthorField,
  global = false,
): Field {
  const b = field.target,
    sceneId = scene.id,
    meta = {
      id: field.id,
      label: field.label,
      help: field.help,
      group: field.group,
    };
  const unknown: Field = {
    ...meta,
    target: { kind: "field", id: field.id, ...(global ? {} : { sceneId }) },
  };
  if (b.kind === "param") {
    const list = b.scope === "game" ? game.parameters : scene.parameters;
    const def = byId(list, b.id);
    if (!def) return unknown;
    const scope = b.scope === "game" ? {} : { sceneId };
    return {
      ...meta,
      target: { kind: "param", id: b.id, ...scope },
      def,
      value: def.value,
      command: (value) => ({
        type: "setParameter",
        scope: b.scope,
        ...scope,
        id: b.id,
        value: value as typeof def.value,
      }),
    };
  }
  if (b.kind === "globalInitial") {
    const def = byId(game.globals, b.id);
    if (!def) return unknown;
    return {
      ...meta,
      def,
      value: def.initial,
      target: { kind: "global", id: b.id },
      command: (value) => ({
        type: "setGlobalInitial",
        id: b.id,
        value: value as typeof def.initial,
      }),
    };
  }
  const n = byId(nodes(scene.root), b.nodeId);
  if (!n) return unknown;
  const target: EditTarget = { kind: "node", sceneId, id: n.id };
  if (b.kind === "prop") {
    const value = n.props?.[b.key];
    return {
      ...meta,
      key: b.key,
      value,
      target,
      command: (next) => ({
        type: "setProperty",
        sceneId,
        nodeId: n.id,
        key: b.key,
        value: next,
      }),
    };
  }
  const def =
    byId(scene.attributes, b.attributeId) ??
    byId(game.attributes, b.attributeId);
  const value = n.initial?.[b.attributeId];
  if (!def || value === undefined) return unknown;
  return {
    ...meta,
    target,
    value,
    def,
    command: (next) => ({
      type: "setInitial",
      nodeId: n.id,
      sceneId,
      attributeId: b.attributeId,
      value: next,
    }),
  };
}
