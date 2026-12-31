import type { ApplicationConfig } from "@mewvis/app-dev";
export const PACKAGE_NAME: RegExp;
export function validateConfig(
  config: unknown,
): Exclude<ApplicationConfig["ui"], false>;
export function packageErrors(manifest: unknown, hasConfig: boolean): string[];
export function permissionErrors(config: unknown): string[];
export function uiSource(project: { uiEntry: string }): string;
