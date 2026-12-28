import type { AppearanceSettings, AppearanceSnapshot } from "design-system/lib/appearance";
import { invoke } from "@/transport";

export const getAppearanceSettings = () => invoke<AppearanceSnapshot | null>("get_appearance_settings");

export const saveAppearanceSettings = (input: AppearanceSettings, ifAbsent = false) =>
  invoke<AppearanceSnapshot>("save_appearance_settings", { input, ifAbsent });
