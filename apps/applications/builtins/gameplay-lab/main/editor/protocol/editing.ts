import type {
  Attribute,
  AuthorField,
  Diagnostic,
  EditTarget,
  Game,
  Global,
  Node,
  ParamRef,
  Parameter,
  Path,
  Prototype,
  Reference,
  Rule,
  Scalar,
  SceneFragment,
  Scope,
  Value,
} from "./model";
type Here = { sceneId: string };
type Local = Here & { nodeId: string };
type Definition = { scope: Scope; sceneId?: string; id: string };
type RuleOwner = { sceneId?: string; prototypeId?: string };
export type ImportScene = {
  type: "importScene";
  fragment: SceneFragment;
  assetMap?: Record<string, string>;
  share?: EditTarget[];
  acknowledgeGameRules?: boolean;
  newSceneId?: string;
};
export type Edit =
  | { type: "replaceGame"; game: Game }
  | { type: "setTitle"; title: string }
  | { type: "setClock"; ticksPerSecond?: number }
  | { type: "insertScene"; sceneId: string; name: string }
  | (Here &
      (
        | { type: "setEntryScene" | "removeScene" }
        | { type: "renameScene"; name: string }
        | { type: "copyScene"; newSceneId?: string; name?: string }
      ))
  | ImportScene
  | (Here & {
      type: "insertNode";
      parentId: string;
      node: Node;
      index?: number;
    })
  | (Local &
      (
        | { type: "removeNode" }
        | { type: "renameNode"; name: string }
        | {
            type: "moveNode" | "copySubtree";
            parentId: string;
            index?: number;
            targetSceneId?: string;
          }
        | { type: "setProperty"; key: string; value: Value }
        | { type: "unbindProperty"; key: string }
        | { type: "setInitial"; attributeId: string; value: Value }
        | { type: "removeInitial"; attributeId: string }
        | { type: "setLayout"; x: number; y: number }
      ))
  | (Definition &
      (
        | { type: "setParameter"; value: Scalar }
        | { type: "removeParameter" | "removeAttribute" }
        | { type: "updateAttribute"; changes: Partial<Omit<Attribute, "id">> }
        | { type: "updateParameter"; changes: Partial<Omit<Parameter, "id">> }
      ))
  | { type: "insertParameter"; sceneId?: string; parameter: Parameter }
  | { type: "insertAttribute"; sceneId?: string; attribute: Attribute }
  | { type: "insertPrototype"; prototype: Prototype }
  | {
      type: "updatePrototype";
      id: string;
      changes: Partial<Omit<Prototype, "id">>;
    }
  | { type: "removePrototype" | "removeGlobal"; id: string }
  | { type: "insertGlobal"; global: Global }
  | { type: "updateGlobal"; id: string; changes: Partial<Omit<Global, "id">> }
  | { type: "setGlobalInitial"; id: string; value: Scalar | ParamRef }
  | (RuleOwner &
      (
        | { type: "insertRule"; rule: Rule; index?: number }
        | { type: "replaceRule"; ruleId: string; rule: Rule }
        | {
            type: "setRuleOwner";
            ruleId: string;
            ownerId?: string;
            ownerPrototypeId?: string;
          }
        | { type: "moveRule"; ruleId: string; index: number }
        | { type: "removeRule"; ruleId: string }
      ))
  | { type: "bindParameter"; path: Path; parameter: ParamRef; expected: Value }
  | { type: "detachParameter"; path: Path; expected: ParamRef }
  | { type: "setAuthoringField"; sceneId?: string; field: AuthorField }
  | { type: "removeAuthoringField"; sceneId?: string; id: string };
export type EditCommand = Edit | { type: "batch"; commands: Edit[] };
export type ApplyResult =
  | {
      status: "ready";
      next: Game;
      changes: EditTarget[];
      impact: Reference[];
      diagnostics: Diagnostic[];
      playable: boolean;
      idMap: Record<string, string>;
    }
  | {
      status: "rejected" | "needsResolution";
      diagnostics: Diagnostic[];
      impact: Reference[];
    }
  | { status: "unchanged"; diagnostics: Diagnostic[]; impact: Reference[] };
