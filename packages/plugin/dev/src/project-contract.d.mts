import type { PluginConfig } from "@mewvis/plugin-dev";
export const PACKAGE_NAME: RegExp;
export function validateConfig(config: unknown): PluginConfig["app"];
export function packageErrors(manifest: unknown): string[];
export function permissionErrors(config: unknown): string[];
export function uiSource(project: { uiEntry: string }): string;
export function categoryOf(
  config: PluginConfig,
): NonNullable<PluginConfig["category"]>;

export function packageManifest(
  config: PluginConfig,
  uiEntry?: string,
): Record<string, any>;
export function hostSource(
  project: { hostEntry?: string; toolsEntry?: string; skillsEntry?: string },
  name: string,
): string;
