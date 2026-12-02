import { createBoardModel } from "../../game-design/gameplays/board-economy";
import type { DesignModel } from "../projects/model";
import { blankNarrative } from "../../game-design/gameplays/branching-story";
import {
  cardScoringPresets,
  createCardScoringModel,
} from "../../game-design/gameplays/card-scoring";
import type { PresetSummary } from "../../game-design/shared/composition/contracts";
import type { FrameworkId } from "../../game-design/shared/gameplay-contracts";
import {
  doudizhuPresets,
  createDoudizhuModel,
} from "../../game-design/gameplays/doudizhu";
import { blankModel } from "../../game-design/gameplays/resource-development";

export interface FrameworkCreation {
  presets: readonly PresetSummary[];
  hint: string;
  create(name: string, presetId?: string): DesignModel;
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
