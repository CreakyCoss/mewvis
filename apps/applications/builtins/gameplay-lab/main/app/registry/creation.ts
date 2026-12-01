import { createBoardModel } from "../../game-design";
import type { DesignModel } from "../projects/model";
import type { CardModel } from "../../game-design/domains/card/model";
import { blankNarrative } from "../../game-design/gameplays/branching-story/model";
import {
  cardScoringPresets,
  applyCardScoringPreset,
} from "../../game-design/gameplays/card-scoring/composition/presets";
import { createCardScoringModel } from "../../game-design/gameplays/card-scoring/structure";
import type { PresetSummary } from "../../game-design/composition/contracts";
import type { FrameworkId } from "../../game-design/contracts";
import { doudizhuPresets } from "../../game-design/gameplays/doudizhu/composition/presets";
import { createDoudizhuModel } from "../../game-design/gameplays/doudizhu/model";
import { blankModel } from "../../game-design/numeric/runtime";

export interface FrameworkCreation {
  presets: readonly PresetSummary[];
  hint: string;
  create(name: string, presetId?: string): DesignModel;
  prepareExample?(model: DesignModel): DesignModel;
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
    create: (name, preset = "paired-scoring") => {
      const model = createCardScoringModel(name);
      applyCardScoringPreset(model, preset);
      return model;
    },
    prepareExample: (input) => {
      const model = structuredClone(input) as CardModel;
      if (model.format !== "gameplay-card-v1")
        throw new Error("示例与玩法框架不兼容。");
      applyCardScoringPreset(model, "paired-scoring");
      return model;
    },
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
