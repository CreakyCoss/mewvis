import type {
  Catalog,
  Command,
  Diagnostic,
  EditCommand,
  EditTarget,
  EntityId,
  Game,
  IdRequest,
  Inspection,
  Options,
  PlayerInput,
  Projection,
  Reference,
  ReferenceReport,
} from "../editor/protocol";
export type AssetReader = {
  acquire(
    id: string,
    signal: AbortSignal,
  ): Promise<{ url: string; release(): void }>;
};
type Source<T> = { read: () => T; subscribe: (fn: () => void) => () => void };
export type EditStamp = { sessionId: string; revision: number; epoch: number };
export type OpeningProbe = {
  projection: Projection;
  commands: readonly Command[];
  inspect: (
    command: Command,
  ) =>
    | { changes: string[]; message?: string; sampled: boolean; fault?: string }
    | undefined;
};
export type EditSnapshot = {
  readonly stamp: EditStamp;
  readonly game: Game;
  sceneId: string;
  target: EditTarget;
  diagnostics: Diagnostic[];
  readOnly: boolean;
  opening?: () => OpeningProbe | undefined;
  describe: () => Catalog;
  inspect: (target: EditTarget) => Inspection;
  references: (target: EditTarget) => ReferenceReport;
  planIds: (requests: IdRequest[]) => string[];
  assets: AssetReader;
  assetIds: readonly string[];
};
export type EditReceipt =
  | { status: "accepted" | "unchanged" | "stale" }
  | {
      status: "rejected" | "needsResolution";
      diagnostics: Diagnostic[];
      impact: Reference[];
    }
  | { status: "review"; ticket: string; impact: Reference[] };
export type EditHost = Source<EditSnapshot> & {
  focus: (target: EditTarget) => void;
  reveal: (mode: "simple" | "advanced", target: EditTarget) => void;
  submit: (
    base: EditStamp,
    command: EditCommand,
    group?: string,
  ) => EditReceipt;
  preview: (base: EditStamp, command: EditCommand) => EditReceipt;
  accept: (ticket: string) => EditReceipt;
  cancel: (ticket: string) => void;
  endGroup: (group: string) => void;
};
export type PlaySnapshot = {
  projection: Projection;
  commands: Command[];
  reports: string[];
  options: (input: PlayerInput) => Options;
  assets: AssetReader;
};
export type PlayReceipt = {
  status: "played" | "stale" | "blocked";
  reason?: string;
  revision: number;
};
export type PlayHost = Source<PlaySnapshot> & {
  send: (input: PlayerInput) => PlayReceipt;
};
export type ActiveEditor = {
  openRuleLibrary?: () => void;
  finishInput: () => "settled" | "pending" | "invalid";
};
export type EditorProps = {
  host: EditHost;
  activate: (api: ActiveEditor) => () => void;
};
export type PlayerProps = {
  host: PlayHost;
  textOnly?: boolean;
  inline?: boolean;
  /** Optional observation only. The player never receives an edit host. */
  onFocusEntity?: (id: EntityId | undefined) => void;
};

export type Observation = {
  id: string;
  label: string;
  values: (string | number | boolean | undefined)[];
};
export type TrialSummary = {
  labels: string[];
  metrics: Observation[];
  reports: string[][];
  seed: number;
  outcome?: string;
  note?: string;
};
export type TrialHost = PlayHost & {
  summarize: () => TrialSummary;
  rewind: () => void;
  advance?: (ticks: number) => void;
};
export type TrialProps = {
  host: TrialHost;
  restart: (baseline: boolean) => void;
  canRepeat: boolean;
};
