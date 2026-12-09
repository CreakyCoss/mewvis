import type { SimulatorRef } from "./shared/contracts";
import {
  boardEconomyDefinition,
  createBoardBaseline,
  createBoardModel,
  type BoardModel,
} from "./gameplays/board-economy";
import {
  branchingStoryDefinition,
  blankNarrative,
  createStoryBaseline,
  type NarrativeModel,
} from "./gameplays/branching-story";

import type {
  FrameworkDefinition,
  FrameworkId,
  GameTypeId,
} from "./shared/gameplay-contracts";

import {
  blankModel,
  resourceDevelopmentDefinition,
  resourceDevelopmentExample,
} from "./gameplays/resource-development";
import {
  cardScoringDefinition,
  cardScoringExample,
  cardScoringPresets,
  createCardScoringModel,
} from "./gameplays/card-scoring";
import type { PresetSummary } from "./shared/composition/contracts";
import {
  doudizhuDefinition,
  doudizhuPresets,
  type DoudizhuModel,
  createDoudizhuModel,
} from "./gameplays/doudizhu";
import { copy } from "./shared/utils";

import type { Model, NumericModel } from "./shared/turns/model";
import type { CardModel } from "./shared/cards/model";

export type GameplayModel = Model | BoardModel | NarrativeModel | DoudizhuModel;
export type { FrameworkId, GameTypeId } from "./shared/gameplay-contracts";
export const gameTypes = [
  { id: "card", name: "卡牌", description: "用卡牌与牌库设计自己的玩法方案。" },
  {
    id: "systems",
    name: "回合资源经营",
    description: "设计资源、行动、产出、能力与发展目标。",
  },
  {
    id: "narrative",
    name: "文字冒险",
    description: "设计人物、剧情、选择、条件与后果。",
  },
  {
    id: "board",
    name: "棋盘经济",
    description: "设计环形棋盘、地块、资金与资产归属。",
  },
] as const;
export const frameworks: readonly FrameworkDefinition[] = [
  cardScoringDefinition,
  doudizhuDefinition,
  resourceDevelopmentDefinition,
  branchingStoryDefinition,
  boardEconomyDefinition,
];
export const gameTypeName = (id: GameTypeId) =>
  gameTypes.find((type) => type.id === id)?.name ?? id;
export const frameworkDefinition = (id: FrameworkId | null | undefined) =>
  frameworks.find((framework) => framework.id === id);
export const isGameType = (value: unknown): value is GameTypeId =>
  gameTypes.some((type) => type.id === value);
export const isFramework = (value: unknown): value is FrameworkId =>
  frameworks.some((framework) => framework.id === value);
export const frameworkForSimulator = (
  ref: SimulatorRef | null | undefined,
): FrameworkId | null =>
  frameworks.find(
    (framework) =>
      framework.simulator.id === ref?.id &&
      framework.simulator.version === ref?.version,
  )?.id ?? null;
export const defaultFramework = (type: GameTypeId) =>
  frameworks.find((framework) => framework.gameType === type)!;

export interface FrameworkCreation {
  presets: readonly PresetSummary[];
  hint: string;
  create(name: string, presetId?: string): GameplayModel;
}
const registrations: Record<FrameworkId, FrameworkCreation> = {
  "board-economy": {
    presets: [],
    hint: "从空白棋盘开始，配置起点、自己的地产与现金流规则。",
    create: createBoardModel,
  },
  doudizhu: {
    presets: doudizhuPresets,
    hint: "保留固定 54 张牌和叫分流程，直接调整自己的出牌及结算规则。",
    create: createDoudizhuModel,
  },
  "card-scoring": {
    presets: cardScoringPresets,
    hint: "准备计分结构与空牌库，填写自己的卡牌，按需启用兼容模块。",
    create: createCardScoringModel,
  },
  "resource-development": {
    presets: [],
    hint: "保留框架所需结构，从自己的内容开始设计。",
    create: blankModel,
  },
  "branching-story": {
    presets: [],
    hint: "保留叙事结构，从自己的场景、选项与人物开始设计。",
    create: blankNarrative,
  },
};
export const frameworkCreation = (id: FrameworkId | null | undefined) =>
  id ? registrations[id] : undefined;

export function createFrameworkModel(
  id: FrameworkId,
  name: string,
  presetId?: string,
) {
  const registration = frameworkCreation(id);
  if (!registration) throw new Error("玩法框架不受支持。");
  if (
    presetId !== undefined &&
    !registration.presets.some((preset) => preset.id === presetId)
  )
    throw new Error("预设不受支持或与玩法框架不兼容。");
  return registration.create(name, presetId);
}

export const harborPreset = {
  id: "harbor",
  gameplayId: "board-economy",
  name: "港湾地产",
  description: "掷骰前进，买下港湾的地产，靠租金周转。",
  create: createBoardBaseline,
} as const;

export const playablePresets = [
  harborPreset,
  {
    id: "classic-landlord",
    gameplayId: "doudizhu",
    name: "斗地主",
    description: "和两位电脑对手叫分、出牌，先打完手牌。",
    create: () => createDoudizhuModel("经典斗地主"),
  },
  {
    id: "combination",
    gameplayId: "card-scoring",
    name: "组合计分",
    description: "从手牌里凑组合，利用配对和倍率达到目标分。",
    create: () => copy(cardScoringExample) as CardModel,
  },
  {
    id: "development",
    gameplayId: "resource-development",
    name: "回合资源发展",
    description: "在提升产能和推进研究之间做取舍。",
    create: () => copy(resourceDevelopmentExample) as NumericModel,
  },
  {
    id: "mist-harbor",
    gameplayId: "branching-story",
    name: "雾港来信",
    description: "在雾港做出选择，看看一封信会去往哪里。",
    create: createStoryBaseline,
  },
] as const;
export type PlayablePreset = (typeof playablePresets)[number];
export type TemplateId = PlayablePreset["id"];

export function isTemplateId(value: unknown): value is TemplateId {
  return playablePresets.some(({ id }) => id === value);
}

export function playablePreset(id: TemplateId) {
  const preset = playablePresets.find((item) => item.id === id);
  if (!preset) throw new Error("请选择内置预设。");
  return preset;
}

export function exampleModel(id: TemplateId) {
  return playablePreset(id).create();
}

export function exampleSimulator(id: TemplateId) {
  return copy(frameworkDefinition(playablePreset(id).gameplayId)!.simulator);
}
