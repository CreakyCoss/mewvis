import type { EditorRegistration } from "../../host/types";
import { builtinItems } from "./behaviors";
import { componentTree } from "./components/tree";
import { rulePresetOptions } from "./rule-presets";
import { templates } from "./templates";

export const defaultEditor = {
  id: "default",
  label: "场景编辑器",
  definition: { componentTree, behaviorItems: builtinItems, templates },
  rulePresets: rulePresetOptions,
} satisfies EditorRegistration;
