import type { GameComposition } from "../composition/contracts";
import type { ReadinessIssue, SimulatorRef } from "../contracts";
import type { Choice, Run, startRun, step } from "./engine";
import type { Model } from "./model";

export interface RunSnapshot {
  composition?: GameComposition;
  moduleStates?: Record<string, unknown>;
}

export interface SimulatorDefinition {
  ref: SimulatorRef;
  name: string;
  description: string;
  validate(model: Model): ReadinessIssue[];
  initialize: typeof startRun;
  advance: typeof step;
  prepareDecision?(run: Run): Run;
  chooseModule?(run: Run): Choice | undefined;
  snapshot?(run: Run): RunSnapshot;
}
