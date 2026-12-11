import type { EditorRegistration } from "../types";
import { builtinItems } from "./behaviors";
import { componentTree } from "./components/tree";
import { rulePresetOptions } from "./rule-presets";

export const defaultEditor = {
  id: "default",
  label: "场景编辑器",
  definition: { componentTree, behaviorItems: builtinItems },
  rulePresets: rulePresetOptions,
} satisfies EditorRegistration;
