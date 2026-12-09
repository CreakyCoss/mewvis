import { validateBoard } from "../../game-design/gameplays/board-economy";
import { validateModel } from "../../game-design/shared/turns/model";
import { validateNarrative } from "../../game-design/gameplays/branching-story";
import {
  frameworkDefinition,
  isFramework,
  isGameType,
} from "../../game-design/registry";
import { validateDoudizhu } from "../../game-design/gameplays/doudizhu";
import { isSimulatorRef } from "../../game-design/shared/contracts";
import { copy } from "../../game-design/shared/utils";
import { isTemplateId, playablePreset } from "../../game-design/registry";
import type {
  AnyProject,
  DesignBrief,
  DesignModel,
  Project,
  Version,
} from "./model";
import { normalize } from "./paths";

export const object = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
export const identifier = (value: unknown): value is string =>
  typeof value === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
export const validBrief = (value: unknown): value is DesignBrief =>
  object(value) &&
  ["coreLoop", "question"].every(
    (key) =>
      typeof value[key] === "string" && String(value[key]).length <= 4000,
  );
export const validateDesign = (model: unknown, draft = false) =>
  (model as { format?: string })?.format === "gameplay-board-economy-v1"
    ? validateBoard(model, draft)
    : (model as { format?: string })?.format === "gameplay-doudizhu-v1"
      ? validateDoudizhu(model, draft)
      : (model as { format?: string })?.format === "gameplay-narrative-v1"
        ? validateNarrative(model, draft)
        : validateModel(model, draft);
function typed(value: Record<string, unknown>, model: unknown) {
  if (
    !object(model) ||
    !isGameType(value.gameType) ||
    !(value.direction === null || isFramework(value.direction)) ||
    !(value.simulator === null || isSimulatorRef(value.simulator)) ||
    !validBrief(value.brief)
  )
    return false;
  const format = value.direction
    ? frameworkDefinition(
        value.direction as import("../../game-design/shared/gameplay-contracts").FrameworkId,
      )?.schema
    : value.gameType === "board"
      ? "gameplay-board-economy-v1"
      : value.gameType === "card"
        ? "gameplay-card-v1"
        : value.gameType === "narrative"
          ? "gameplay-narrative-v1"
          : "gameplay-model-v1";
  return (
    model.format === format &&
    (value.direction === null ||
      frameworkDefinition(value.direction)?.gameType === value.gameType)
  );
}
export function validateVersions(
  value: unknown,
): value is Version<DesignModel>[] {
  if (!Array.isArray(value) || value.length > 10) return false;
  const ids = new Set<string>();
  return value.every((version) => {
    if (
      !object(version) ||
      !identifier(version.id) ||
      ids.has(version.id) ||
      typeof version.name !== "string" ||
      typeof version.createdAt !== "string" ||
      !typed(version, version.model) ||
      validateDesign(version.model).length
    )
      return false;
    ids.add(version.id);
    return true;
  });
}
export function parseProjectDocument(
  value: unknown,
  location: { workspaceId: string; path: string },
): AnyProject {
  if (!object(value) || !object(value.project))
    throw new Error("项目 JSON 格式不完整。");
  const { project: metadata, ...model } = value;
  if (
    metadata.format !== "gameplay-project-v4" ||
    !identifier(metadata.id) ||
    !(metadata.exampleId === null || isTemplateId(metadata.exampleId)) ||
    typeof metadata.createdAt !== "string" ||
    !typed(metadata, model) ||
    !validateVersions(metadata.versions) ||
    validateDesign(model, true).length
  )
    throw new Error("项目 JSON 无法读取，或项目类型与模型不一致。");
  if (
    model.format === "gameplay-board-economy-v1" ||
    model.format === "gameplay-narrative-v1" ||
    model.format === "gameplay-card-v1"
  )
    throw new Error(
      "棋盘经济、分支剧情和组合计分项目使用 project.json 和 design.json。",
    );
  if (
    (metadata.exampleId !== null &&
      playablePreset(metadata.exampleId).gameplayId !== metadata.direction) ||
    metadata.versions.some(
      (v) =>
        v.model.format === "gameplay-board-economy-v1" ||
        v.model.format === "gameplay-narrative-v1",
    ) ||
    metadata.versions.some(
      (v) =>
        (v.model.format === "gameplay-doudizhu-v1") !==
        (model.format === "gameplay-doudizhu-v1"),
    )
  )
    throw new Error("项目类型、玩法框架与策划模型不一致。");
  return {
    id: metadata.id,
    workspaceId: location.workspaceId,
    path: normalize(location.path),
    gameType: metadata.gameType,
    direction: metadata.direction,
    simulator: metadata.simulator,
    brief: metadata.brief,
    exampleId: metadata.exampleId,
    createdAt: metadata.createdAt,
    model,
    versions: metadata.versions,
  } as unknown as AnyProject;
}
export function projectDocument<M extends DesignModel>(project: Project<M>) {
  const document = {
    ...copy(project.model),
    project: {
      format: "gameplay-project-v4",
      id: project.id,
      gameType: project.gameType,
      direction: project.direction,
      simulator: copy(project.simulator),
      brief: copy(project.brief),
      exampleId: project.exampleId,
      createdAt: project.createdAt,
      versions: copy(project.versions),
    },
  };
  parseProjectDocument(document, project);
  return document;
}
