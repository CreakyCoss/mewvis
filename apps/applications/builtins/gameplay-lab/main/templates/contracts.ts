import type { Game, Scalar, SceneFragment } from "../editor/protocol";
export type AssetSource = {
  id: string;
  type: string;
  source: string;
  required: boolean;
};
export type InputValues = Record<string, Scalar>;
export type InputSpec = {
  id: string;
  label: string;
  default: Scalar;
  type: "integer" | "number" | "string" | "boolean" | "enum";
  min?: number;
  max?: number;
  choices?: { label: string; value: string }[];
};
export type SceneBinding = { ref: "scene"; id: string };
export type SceneInputs = {
  sceneId: string;
  bindings: Record<string, SceneBinding>;
};
export type Entry = {
  label: string;
  bindings?: { id: string; label: string; kind: "scene"; required: boolean }[];
};
/** A named set of creation inputs, entirely resolved before the game is made. */
export type Opening = {
  id: string;
  title: string;
  summary: string;
  hint: string;
  inputs: InputValues;
};
export type TemplateManifest = {
  id: string;
  version: string;
  title: string;
  summary: string;
  tags: string[];
  guide?: {
    tagline: string;
    pitch: string;
    steps: string[];
    editable: string;
  };
  openings?: Opening[];
  cover?: string;
  coverSprites?: {
    composition?: "trail" | "crossing";
    asset: string;
    columns: number;
    rows: number;
    frames: number[];
  };
  requires: Record<string, number>;
  inputs: InputSpec[];
  assets: AssetSource[];
  entries: { game?: Entry; scene?: Entry };
};
type BuildInputs = { inputs: InputValues; seed?: number };
export type GameRequest = BuildInputs & { kind: "game" };
export type SceneRequest = BuildInputs & SceneInputs & { kind: "scene" };
export type GameOutput = { kind: "game"; game: Game; assets: AssetSource[] };
export type SceneOutput = {
  kind: "scene";
  assets: AssetSource[];
} & SceneFragment;
type GameEntry = { build: (req: Readonly<GameRequest>) => GameOutput };
type SceneEntry = { build: (req: Readonly<SceneRequest>) => SceneOutput };
export type Advice = { message: string; caution?: boolean };
export type Template = {
  manifest: TemplateManifest;
  advise?: (inputs: Readonly<InputValues>) => Advice;
} & (
  | { game: GameEntry; scene?: SceneEntry }
  | { scene: SceneEntry; game?: GameEntry }
);
export type Catalog = {
  list(kind?: "game" | "scene"): TemplateManifest[];
  get(id: string): TemplateManifest;
  openingAdvice?(id: string, inputs: InputValues): Advice | undefined;
  game(id: string, inputs?: InputValues, seed?: number): GameOutput;
  scene(
    id: string,
    target: SceneInputs,
    inputs?: InputValues,
    seed?: number,
  ): SceneOutput;
};
