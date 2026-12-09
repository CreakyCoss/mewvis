import { boardEconomyDefinition } from "./gameplays/board-economy/definition";
import type { BoardModel } from "./gameplays/board-economy/model";
import { validateBoard } from "./gameplays/board-economy/validation";
import { branchingStoryDefinition } from "./gameplays/branching-story/definition";
import type { NarrativeModel } from "./gameplays/branching-story/model";
import { validateNarrative } from "./gameplays/branching-story/validation";
import { cardScoringDefinition } from "./gameplays/card-scoring/definition";
import { cardScoringSimulator } from "./gameplays/card-scoring/runtime";
import { resourceDevelopmentDefinition } from "./gameplays/resource-development/definition";
import { resourceSimulator } from "./gameplays/resource-development/runtime";
import type { NumericModel } from "./shared/turns/model";
import { validateNumericModel } from "./shared/turns/validation";
import type { CardModel } from "./shared/cards/model";
import { validateCardModel } from "./shared/cards/validation";
import type { Issue } from "./shared/contracts";
import { copy } from "./shared/utils";

export const DESIGN_FILE_MAX_BYTES = 4 * 1024 * 1024;

interface DocumentEnvelope<Id extends string, Model> {
  format: "gameplay-design";
  schemaVersion: 1;
  gameplayId: Id;
  rulesVersion: number;
  model: Model;
}

export type BoardDesignDocument = DocumentEnvelope<"board-economy", BoardModel>;
export type StoryDesignDocument = DocumentEnvelope<
  "branching-story",
  NarrativeModel
>;
export type CardDesignDocument = DocumentEnvelope<"card-scoring", CardModel>;
export type ResourceDesignDocument = DocumentEnvelope<
  "resource-development",
  NumericModel
>;
export type DesignDocument =
  | BoardDesignDocument
  | StoryDesignDocument
  | CardDesignDocument
  | ResourceDesignDocument;
export type DocumentModel = DesignDocument["model"];

const gameplays = {
  "board-economy": {
    definition: boardEconomyDefinition,
    validate: validateBoard,
  },
  "branching-story": {
    definition: branchingStoryDefinition,
    validate: validateNarrative,
  },
  "card-scoring": {
    definition: cardScoringDefinition,
    validate(model: unknown, draft: boolean) {
      const issues = validateCardModel(model, draft);
      return draft || issues.length
        ? issues
        : cardScoringSimulator.validate(model as CardModel);
    },
  },
  "resource-development": {
    definition: resourceDevelopmentDefinition,
    validate(model: unknown, draft: boolean) {
      const issues = validateNumericModel(model, draft);
      return draft || issues.length
        ? issues
        : resourceSimulator.validate(model as NumericModel);
    },
  },
};

function envelope<Id extends keyof typeof gameplays, Model>(
  gameplayId: Id,
  model: Model,
): DocumentEnvelope<Id, Model> {
  return {
    format: "gameplay-design",
    schemaVersion: 1,
    gameplayId,
    rulesVersion: gameplays[gameplayId].definition.simulator.version,
    model,
  };
}

export function boardDesign(model: BoardModel): BoardDesignDocument {
  return envelope("board-economy", model);
}

export function storyDesign(model: NarrativeModel): StoryDesignDocument {
  return envelope("branching-story", model);
}

export function cardDesign(model: CardModel): CardDesignDocument {
  return envelope("card-scoring", model);
}

export function resourceDesign(model: NumericModel): ResourceDesignDocument {
  return envelope("resource-development", model);
}

export function designDocument(model: DocumentModel): DesignDocument {
  switch (model.format) {
    case "gameplay-board-economy-v1":
      return boardDesign(model);
    case "gameplay-narrative-v1":
      return storyDesign(model);
    case "gameplay-card-v1":
      return cardDesign(model);
    case "gameplay-model-v1":
      return resourceDesign(model);
  }
}

export function validateDesignDocument(input: unknown, draft = false): Issue[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return [{ path: "方案", message: "方案必须是 JSON 对象。" }];
  }
  const value = input as Partial<DesignDocument>;
  const gameplay =
    value.gameplayId === "board-economy" ||
    value.gameplayId === "branching-story" ||
    value.gameplayId === "card-scoring" ||
    value.gameplayId === "resource-development"
      ? gameplays[value.gameplayId]
      : undefined;
  if (
    value.format !== "gameplay-design" ||
    value.schemaVersion !== 1 ||
    !gameplay ||
    value.rulesVersion !== gameplay.definition.simulator.version ||
    Object.keys(value).some(
      (key) =>
        ![
          "format",
          "schemaVersion",
          "gameplayId",
          "rulesVersion",
          "model",
        ].includes(key),
    )
  ) {
    return [{ path: "方案", message: "方案格式、玩法或规则版本不受支持。" }];
  }
  return gameplay.validate(value.model, draft);
}

export function parseDesignDocument<T extends DesignDocument>(
  value: T,
  draft?: boolean,
): T;
export function parseDesignDocument(
  value: unknown,
  draft?: boolean,
): DesignDocument;
export function parseDesignDocument(
  value: unknown,
  draft = false,
): DesignDocument {
  const issues = validateDesignDocument(value, draft);
  if (issues.length)
    throw new Error(issues.map(({ message }) => message).join(" "));
  return copy(value) as DesignDocument;
}

export function exportDesignDocument(document: DesignDocument) {
  const text = JSON.stringify(parseDesignDocument(document), null, 2) + "\n";
  if (new TextEncoder().encode(text).byteLength > DESIGN_FILE_MAX_BYTES)
    throw new Error("方案文件超过 4 MiB，请减少内容后再导出。");
  return text;
}
