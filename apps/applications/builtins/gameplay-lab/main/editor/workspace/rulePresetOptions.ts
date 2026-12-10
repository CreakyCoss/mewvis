import { rulePresets } from "../behaviors/presets";
import type { BehaviorInstance, Value } from "../scene/model";

export interface RulePresetOption {
  rule: BehaviorInstance;
  nodeType: string;
  label: string;
  description: string;
  input?: {
    key: string;
    label?: string;
    apply?(rule: BehaviorInstance, value: Value): void;
  };
}

const attributeInput = { key: "attribute", label: "目标属性" };

export const rulePresetOptions: readonly RulePresetOption[] = [
  {
    rule: rulePresets.landingFee,
    nodeType: "tile",
    label: "落地扣费",
    description: "落到本格，目标属性减 10",
    input: attributeInput,
  },
  {
    rule: rulePresets.landingReward,
    nodeType: "tile",
    label: "落地奖励",
    description: "落到本格，目标属性加 20",
    input: attributeInput,
  },
  {
    rule: rulePresets.lowValueRecovery,
    nodeType: "tile",
    label: "低值补充",
    description: "落到本格，目标属性低于 50 时加 20",
    input: {
      ...attributeInput,
      apply(rule, value) {
        rule.conditions[0].props.attribute = value;
      },
    },
  },
  {
    rule: rulePresets.buttonAdvance,
    nodeType: "actor",
    label: "点击前进",
    description: "点击按钮，沿选定路线前进一格",
    input: { key: "route" },
  },
];
