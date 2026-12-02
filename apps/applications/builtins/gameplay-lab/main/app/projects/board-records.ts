import { copy, uid } from "../../game-design/shared/utils";
import { sameJson } from "../../game-design/shared/json";
import {
  advanceBoardSession,
  boardReplay,
  newBoardSession,
  validateBoard,
  type BoardModel,
  type BoardCommand,
  type BoardSession,
} from "../../game-design/gameplays/board-economy";
import type {
  BoardExperiment,
  BoardSample,
} from "../../game-design/gameplays/board-economy/experiments/model";
export interface BoardRecord extends BoardSession {
  format: "gameplay-board-economy-run-v1";
  projectId: string;
  createdAt: string;
  updatedAt: string;
  simulator: { id: "board-economy"; version: 1 };
}
export function newBoardRecord(
  projectId: string,
  model: BoardModel,
  seed = 42,
): BoardRecord {
  const now = new Date().toISOString();
  const { id, ...session } = newBoardSession(model, seed);
  return {
    format: "gameplay-board-economy-run-v1",
    id,
    projectId,
    createdAt: now,
    updatedAt: now,
    simulator: { id: "board-economy", version: 1 },
    ...session,
  };
}
export function advanceBoardRecord(
  record: BoardRecord,
  command: BoardCommand,
  driver: "manual" | "basic" = "manual",
): BoardRecord {
  return {
    ...advanceBoardSession(record, command, driver),
    updatedAt: new Date().toISOString(),
  };
}
export function parseBoardRecord(
  input: unknown,
  projectId: string,
): BoardRecord {
  const r = input as BoardRecord;
  const object = (v: unknown) =>
    !!v && typeof v === "object" && !Array.isArray(v);
  const date = (v: unknown) =>
    typeof v === "string" && Number.isFinite(Date.parse(v));
  if (
    !object(r) ||
    r.format !== "gameplay-board-economy-run-v1" ||
    Object.keys(r).some(
      (k) =>
        ![
          "format",
          "id",
          "projectId",
          "createdAt",
          "updatedAt",
          "simulator",
          "model",
          "seed",
          "decisions",
          "drivers",
          "final",
        ].includes(k),
    ) ||
    typeof r.id !== "string" ||
    !/^board-run-[\w-]{1,90}$/.test(r.id) ||
    r.projectId !== projectId ||
    !date(r.createdAt) ||
    !date(r.updatedAt) ||
    r.simulator?.id !== "board-economy" ||
    r.simulator.version !== 1 ||
    Object.keys(r.simulator).some((k) => !["id", "version"].includes(k)) ||
    !Array.isArray(r.decisions) ||
    r.decisions.length > 400 ||
    !Array.isArray(r.drivers) ||
    r.drivers.length !== r.decisions.length ||
    !r.drivers.every((d) => d === "manual" || d === "basic") ||
    validateBoard(r.model).length
  )
    throw new Error("棋盘经济记录无效或版本不受支持，原文件已保留。");
  if (!sameJson(boardReplay(r), r.final))
    throw new Error("棋盘记录与冻结规则重算结果不一致，原文件已保留。");
  return copy(r);
}

export function boardSampleRecord(
  experiment: BoardExperiment,
  sample: BoardSample,
): BoardRecord {
  const variant = experiment.variants.find((v) => v.id === sample.variant);
  if (!variant) throw new Error("实验样本缺少冻结规则。");
  return {
    format: "gameplay-board-economy-run-v1",
    id: uid("board-run"),
    projectId: experiment.projectId,
    createdAt: experiment.createdAt,
    updatedAt: experiment.updatedAt,
    simulator: copy(experiment.simulator),
    model: copy(variant.model),
    seed: sample.seed,
    decisions: copy(sample.decisions),
    drivers: sample.decisions.map(() => "basic"),
    final: copy(sample.final),
  };
}
