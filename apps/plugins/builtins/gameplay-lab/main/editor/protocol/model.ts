/** Portable v1 document. All executable definitions and host handles live outside the file. */
export type Scalar = string | number | boolean;
export type Value = Scalar | Value[] | { [key: string]: Value };
export type Fields = Record<string, Value>;
export type Scope = "scene" | "game";
export type ParamRef = { ref: "param"; scope: Scope; id: string };
export type NodeRef = { ref: "node"; id: string };
export type Attribute = {
  id: string;
  label: string;
  type: "integer" | "number" | "boolean" | "string" | "enum";
  min?: number;
  max?: number;
  choices?: string[];
};
export type Parameter = Attribute & { value: Scalar };
export type Global = Attribute & { initial: Scalar | ParamRef };
export type Node = {
  id: string;
  name: string;
  type: string;
  props?: Fields;
  initial?: Fields;
  children?: Node[];
};
export type Part = { type: string; args: Fields };
export type Predicate =
  Part | { all: Predicate[] } | { any: Predicate[] } | { not: Predicate };
export type Selection = {
  from:
    | { type: "children"; parent: NodeRef }
    | { type: "instances"; prototypeId: string; parent?: NodeRef }
    | { type: "nodes"; component: string };
  where?: Predicate;
  orderBy?: (Part & { direction: "asc" | "desc" })[];
  pick:
    | { mode: "all" }
    | { mode: "first" | "random"; count: number }
    | { mode: "player"; min: number; max: number };
};
export type Rule = {
  id: string;
  ownerId?: string;
  ownerPrototypeId?: string;
  on: Part;
  when?: Predicate;
  select?: Selection;
  then: Part[];
  priority?: number;
};
export type Prototype = Omit<Node, "children"> & { rules: Rule[] };
export type Binding =
  | { kind: "param"; scope: Scope; id: string }
  | { kind: "globalInitial"; id: string }
  | { kind: "initial"; nodeId: string; attributeId: string }
  | { kind: "prop"; nodeId: string; key: string };
export type AuthorField = {
  id: string;
  label: string;
  target: Binding;
  group?: string;
  help?: string;
};
export type Authoring = {
  fields?: AuthorField[];
  positions?: { nodeId: string; x: number; y: number }[];
};
export type Scene = {
  id: string;
  name: string;
  parameters: Parameter[];
  attributes: Attribute[];
  root: Node;
  rules: Rule[];
  authoring?: Authoring;
};
export type Game = {
  format: "mewvis.game";
  version: 1;
  title: string;
  requires: Record<string, number>;
  entrySceneId: string;
  parameters: Parameter[];
  globals: Global[];
  attributes: Attribute[];
  prototypes: Prototype[];
  clock?: { ticksPerSecond: number };
  rules?: Rule[];
  scenes: Scene[];
  authoring?: Authoring;
};
export type SharedDefinitions = Pick<
  Game,
  | "requires"
  | "parameters"
  | "globals"
  | "attributes"
  | "prototypes"
  | "rules"
  | "clock"
>;
export type SceneFragment = { scene: Scene; shared: SharedDefinitions };
export type Path = (string | number)[];
export type EditTarget = {
  kind:
    | "game"
    | "scene"
    | "node"
    | "attribute"
    | "param"
    | "global"
    | "prototype"
    | "rule"
    | "asset"
    | "field";
  id: string;
  sceneId?: string;
  prototypeId?: string;
};
export type Diagnostic = {
  code: string;
  message: string;
  severity: "warning" | "error";
  path: Path;
  source?: EditTarget;
  blocks: ("commit" | "play" | "save")[];
  related?: EditTarget;
};
export type AssetUse = { id: string; required: boolean; path: Path };
export type Validation = {
  diagnostics: Diagnostic[];
  playable: boolean;
  saveable: boolean;
  assetUses: AssetUse[];
  requires: Record<string, number>;
};
export type ParseResult =
  | { ok: true; game: Game; diagnostics: Diagnostic[]; readOnly: boolean }
  | { ok: false; diagnostics: Diagnostic[] };
export type Reference = {
  target: EditTarget;
  source: EditTarget;
  path: Path;
  kind: "use" | "owner" | "layout" | "authoring" | "indirect" | "dynamic";
};
export type ReferenceReport = {
  uses: Reference[];
  dependencies: Reference[];
  complete: boolean;
};
export type FieldSpec = {
  label: string;
  kind:
    | "string"
    | "integer"
    | "number"
    | "boolean"
    | "node"
    | "asset"
    | "expression"
    | "enum"
    | "subject"
    | "scene"
    | "object"
    | "variable"
    | "prototype";
  choices?: string[];
  targetTypes?: string[];
  required?: boolean;
  min?: number;
  max?: number;
  default?: Value;
};
export type DefinitionKind =
  "component" | "event" | "action" | "condition" | "query" | "capability";
export type Description = {
  type: string;
  kind: DefinitionKind;
  label: string;
  domain?: "both" | Scope;
  fields?: Record<string, FieldSpec>;
  creation?: "instance" | "fixed" | "fixedOrInstance";
  provides?: string[];
  parents?: string[];
  children?: string[];
  requires?: string[];
  access?: "read" | "write";
};
export type Catalog = {
  modules: Record<string, number>;
  definitions: Description[];
};
export type Inspection = {
  target: EditTarget;
  definition?: Description;
  children: Description[];
  behaviors: Description[];
  diagnostics: Diagnostic[];
  references: ReferenceReport;
  candidates: EditTarget[];
};
export type IdRequest = Omit<EditTarget, "id"> & { base: string };
export function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function nodes(root: Node): Node[] {
  return [root, ...(root.children ?? []).flatMap(nodes)];
}
export function nodeById(scene: Scene, id: string) {
  return nodes(scene.root).find((node) => node.id === id);
}
export function byId<T extends { id: string }>(list: readonly T[], id: string) {
  return list.find((item) => item.id === id);
}
export function sameTarget(a: EditTarget, b: EditTarget) {
  return (
    a.kind === b.kind &&
    a.id === b.id &&
    a.sceneId === b.sceneId &&
    a.prototypeId === b.prototypeId
  );
}
export function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(freeze);
  }
  return value;
}
export function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (Array.isArray(a))
    return (
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((v, i) => equal(v, b[i]))
    );
  return (
    isObject(a) &&
    isObject(b) &&
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((k) => Object.hasOwn(b, k) && equal(a[k], b[k]))
  );
}
export function readPath(value: unknown, path: Path): unknown {
  for (const key of path) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, key))
      return undefined;
    value = (value as Record<string, unknown>)[key];
  }
  return value;
}
