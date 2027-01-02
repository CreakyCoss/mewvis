import type {
  Attribute,
  Fields,
  Game,
  Node,
  Parameter,
  Part,
  Predicate,
  Rule,
  Scene,
  SharedDefinitions,
  Value,
} from "../../editor/protocol";
import type {
  Template,
  TemplateManifest,
  InputValues,
  SceneRequest,
} from "../contracts";

export const part = (type: string, args: Fields = {}): Part => ({ type, args });
export const ref = (id: string): Value => ({ ref: "node", id });
export const param = (id: string): Value => ({
  ref: "param",
  scope: "scene",
  id,
});
export const attr = (id: string, of: Value = "self"): Value => ({
  ref: "attr",
  of,
  id,
});
export const text = (...items: Value[]): Value => ({ text: items });
export const check = (left: Value, op: string, right: Value): Part =>
  part("core.compare", { left, op, right });
export const all = (...conditions: Predicate[]): Predicate => ({
  all: conditions,
});
export const change = (target: Value, delta: Value): Part =>
  part("core.add", { target, delta, overflow: "clamp" });
export const set = (target: Value, value: Value): Part =>
  part("core.set", { target, value });
export const report = (message: Value) => part("core.report", { message });
export const command = (label: Value, disabledReason?: Value) =>
  part("core.command", {
    label,
    ...(disabledReason ? { disabledReason } : {}),
  });
export const rule = (
  ownerId: string,
  id: string,
  on: Part,
  then: Part[],
  when?: Predicate,
  priority?: number,
): Rule => ({
  id,
  ownerId,
  on,
  then,
  ...(when ? { when } : {}),
  ...(priority ? { priority } : {}),
});
export const finish = (outcome: string, message: string) =>
  part("core.finish", { outcome, message });
export const integer = (
  id: string,
  label: string,
  max = 99999,
  min = 0,
): Attribute => ({ id, label, min, max, type: "integer" });
export const numberParam = (
  id: string,
  label: string,
  value: number,
  max = 99999,
  min = 0,
): Parameter => ({ ...integer(id, label, max, min), value });
export const node = (
  type: string,
  id: string,
  name: string,
  props?: Fields,
  children?: Node[],
): Node => ({
  type,
  id,
  name,
  ...(props ? { props } : {}),
  ...(children ? { children } : {}),
});
export function single(
  manifest: TemplateManifest,
  build: (
    id: string,
    values: InputValues,
    request?: SceneRequest,
  ) => { scene: Scene; shared?: Partial<SharedDefinitions> },
  advise?: Template["advise"],
): Template {
  function content(id: string, values: InputValues, request?: SceneRequest) {
    const out = build(id, values, request);
    const shared: SharedDefinitions = {
      parameters: [],
      attributes: [],
      prototypes: [],
      globals: [],
      requires: manifest.requires,
      ...out.shared,
    };
    return { scene: out.scene, shared };
  }
  return {
    manifest,
    advise,
    game: {
      build: (req) => {
        const { shared, scene } = content(manifest.id, req.inputs);
        const game: Game = {
          format: "mewvis.game",
          version: 1,
          title: manifest.title,
          entrySceneId: scene.id,
          scenes: [scene],
          ...shared,
        };
        return { kind: "game", game, assets: manifest.assets };
      },
    },
    scene: {
      build: (req) => ({
        kind: "scene",
        ...content(req.sceneId, req.inputs, req),
        assets: manifest.assets,
      }),
    },
  };
}
export function expose(
  parameters: Parameter[],
  group: (p: Parameter) => string,
) {
  return parameters.map((p) => ({
    id: p.id,
    label: p.label,
    group: group(p),
    target: { kind: "param" as const, scope: "scene" as const, id: p.id },
  }));
}
