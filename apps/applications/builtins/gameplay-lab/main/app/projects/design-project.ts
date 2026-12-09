import {
  designDocument,
  parseDesignDocument,
  type DocumentModel,
} from "../../game-design/document";
import {
  frameworkDefinition,
  isTemplateId,
  playablePreset,
} from "../../game-design/registry";
import { copy } from "../../game-design/shared/utils";
import { identifier, object, validBrief, validateVersions } from "./document";
import {
  isBoardProject,
  isNarrativeProject,
  type AnyProject,
  type Project,
} from "./model";
import { normalize } from "./paths";

const projectFormats = {
  "board-economy": "gameplay-board-project-v1",
  "branching-story": "gameplay-story-project-v1",
} as const;

export function usesDesignFiles(
  project: AnyProject,
): project is Project<DocumentModel> {
  return isBoardProject(project) || isNarrativeProject(project);
}

export function parseDesignProject(
  metadata: unknown,
  design: unknown,
  location: { workspaceId: string; path: string },
): Project<DocumentModel> {
  const document = parseDesignDocument(design, true);
  const framework = frameworkDefinition(document.gameplayId)!;
  if (
    !object(metadata) ||
    metadata.format !== projectFormats[document.gameplayId] ||
    metadata.designId !== document.model.id ||
    !identifier(metadata.id) ||
    typeof metadata.createdAt !== "string" ||
    !validBrief(metadata.brief) ||
    !validateVersions(metadata.versions) ||
    !(
      metadata.presetId === null ||
      (isTemplateId(metadata.presetId) &&
        playablePreset(metadata.presetId).gameplayId === document.gameplayId)
    ) ||
    metadata.versions.some(
      ({ model, direction, gameType }) =>
        model.format !== document.model.format ||
        direction !== document.gameplayId ||
        gameType !== framework.gameType,
    )
  ) {
    throw new Error("项目类型、方案标识、预设来源或命名版本不匹配。");
  }
  return {
    id: metadata.id,
    workspaceId: location.workspaceId,
    path: normalize(location.path),
    gameType: framework.gameType,
    direction: document.gameplayId,
    simulator: copy(framework.simulator),
    brief: metadata.brief,
    exampleId: metadata.presetId,
    createdAt: metadata.createdAt,
    model: document.model,
    versions: metadata.versions as Project<DocumentModel>["versions"],
  };
}

export function designProjectDocuments(project: Project<DocumentModel>) {
  const design = designDocument(project.model);
  const metadata = {
    format: projectFormats[design.gameplayId],
    id: project.id,
    designId: project.model.id,
    presetId: project.exampleId,
    createdAt: project.createdAt,
    brief: project.brief,
    versions: project.versions,
  };
  parseDesignProject(metadata, design, project);
  return { metadata, design };
}
