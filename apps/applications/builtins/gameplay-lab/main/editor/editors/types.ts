import type { EditorDefinition } from "../core/definition";
import type { BehaviorInstance, Value } from "../core/scene/model";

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

export interface EditorRegistration {
  id: string;
  label: string;
  definition: EditorDefinition;
  rulePresets?: readonly RulePresetOption[];
}
