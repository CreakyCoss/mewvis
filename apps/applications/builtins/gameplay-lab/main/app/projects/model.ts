import type { BoardModel } from "../../game-design/gameplays/board-economy";
import type { CardModel } from "../../game-design/shared/cards/model";
import type { Model } from "../../game-design/shared/turns/model";
import type { NarrativeModel } from "../../game-design/gameplays/branching-story";
import type {
  FrameworkId,
  GameTypeId,
  GameplayModel,
  TemplateId,
} from "../../game-design/registry";
import type { DoudizhuModel } from "../../game-design/gameplays/doudizhu";
import type { SimulatorRef } from "../../game-design/shared/contracts";
import type { IncompatibleData } from "./incompatible";
export interface DesignBrief {
  coreLoop: string;
  question: string;
}
export const emptyBrief = (): DesignBrief => ({ coreLoop: "", question: "" });
export type DesignModel = GameplayModel;
export const isDoudizhuProject = (p: AnyProject): p is Project<DoudizhuModel> =>
  p.model.format === "gameplay-doudizhu-v1";
export interface Version<M extends DesignModel = Model> {
  gameType: GameTypeId;
  direction: FrameworkId | null;
  simulator: SimulatorRef | null;
  brief: DesignBrief;
  id: string;
  name: string;
  model: M;
  createdAt: string;
}
export interface Project<M extends DesignModel = Model> {
  gameType: GameTypeId;
  direction: FrameworkId | null;
  simulator: SimulatorRef | null;
  brief: DesignBrief;
  id: string;
  model: M;
  versions: Version<M>[];
  workspaceId: string;
  path: string;
  exampleId: TemplateId | null;
  createdAt: string;
}
export type AnyProject = Project<DesignModel>;
export const isNarrativeProject = (
  p: AnyProject,
): p is Project<NarrativeModel> => p.model.format === "gameplay-narrative-v1";
export const isCardScoringProject = (p: AnyProject): p is Project<CardModel> =>
  p.model.format === "gameplay-card-v1";
export const isTurnProject = (p: AnyProject): p is Project<Model> =>
  p.model.format === "gameplay-model-v1" ||
  p.model.format === "gameplay-card-v1";
export interface Workspace<M extends DesignModel = Model> {
  format: "gameplay-workspace-v2";
  active: string;
  projects: Project<M>[];
  errors: string[];
  incompatible: IncompatibleData[];
}
export function initialWorkspace<
  M extends DesignModel = Model,
>(): Workspace<M> {
  return {
    format: "gameplay-workspace-v2",
    active: "",
    projects: [],
    errors: [],
    incompatible: [],
  };
}

export const isBoardProject = (p: AnyProject): p is Project<BoardModel> =>
  p.model.format === "gameplay-board-economy-v1";
