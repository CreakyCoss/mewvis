import type { SimulatorRef } from "../shared/contracts";
import type { Model } from "../shared/turns/model";
import type { SimulatorDefinition } from "../shared/turns/simulator";
import { cardScoringSimulator } from "./card-scoring";
import { resourceSimulator } from "./resource-development";

const simulators: readonly SimulatorDefinition[] = [
  resourceSimulator,
  cardScoringSimulator,
];

export const simulatorDefinition = (ref: SimulatorRef | null | undefined) =>
  simulators.find(
    (simulator) =>
      simulator.ref.id === ref?.id && simulator.ref.version === ref.version,
  );

export const simulatorName = (ref: SimulatorRef | null | undefined) =>
  ref
    ? (simulatorDefinition(ref)?.name ??
      `未支持的模拟器 ${ref.id} v${ref.version}`)
    : "尚未选择";

export const defaultTurnSimulator = (model: Model): SimulatorRef =>
  model.format === "gameplay-card-v1"
    ? cardScoringSimulator.ref
    : resourceSimulator.ref;
