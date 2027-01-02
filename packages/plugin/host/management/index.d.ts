import { PRODUCT_KEYS } from "@mewvis/product-config";
import type {
  ExtensionManifest,
  ExtensionSource,
  JsonObject,
} from "../native.js";

export interface ExtensionPackageRegistration {
  path: string;
  enabled?: boolean;
  config?: JsonObject;
  toolRisks?: ExtensionSource["toolRisks"];
  commandRisks?: ExtensionSource["commandRisks"];
}
export interface PluginRecord extends ExtensionPackageRegistration {
  moduleId?: string;
  review?: string;
  workspaceId?: string;
  id: string;
  enabled: boolean;
}
export interface PluginCatalogRecord extends PluginRecord {
  source: "bundled" | "installed";
  packageJson?: Record<string, any>;
  error?: string;
}
export interface PluginRegistryOptions {
  bundledPath?: string;
}
export interface ExtensionPackage {
  root: string;
  modules: ExtensionManifest["modules"];
  manifest: ExtensionManifest;
  packageJson: {
    name: string;
    version: string;
    type: "module";
    [PRODUCT_KEYS.pluginManifest]: {
      contributes: ExtensionManifest;
      defaultEnabled?: boolean;
    };
    [key: string]: unknown;
  };
}
export function resolveExtensionConfig(
  manifest: ExtensionManifest,
  input?: JsonObject,
): JsonObject;
export function readPluginMetadata(path: string): {
  root: string;
  packageJson: Record<string, any>;
};
export function parseExtensionPackage(
  root: string,
  packageJson: Record<string, any>,
  options?: { checkEntry?: boolean; module?: "agent" | "ui" },
): ExtensionPackage;
export function readExtensionPackage(
  path: string,
  options?: {
    checkEntry?: boolean;
    module?: "agent" | "ui";
    decode?: (metadata: unknown) => unknown;
  },
): ExtensionPackage;
export function resolveExtensionPackages(
  packages: readonly ExtensionPackageRegistration[],
): ExtensionSource[];
export function readPluginSettings(path: string): {
  version: 1;
  packages: PluginRecord[];
  bundled?: Record<string, Omit<ExtensionPackageRegistration, "path">>;
};
export function loadPluginAgentSources(
  path?: string,
  options?: PluginRegistryOptions,
): ExtensionSource[];
export function packageDigest(path: string): string;
export function createPluginRegistry(
  settingsPath: string,
  options?: PluginRegistryOptions,
): {
  list(): PluginCatalogRecord[];
  add(
    path: string,
    options?: Omit<ExtensionPackageRegistration, "path">,
    approval?: { review?: string; workspaceId?: string },
  ): Promise<PluginRecord>;
  configure(
    id: string,
    patch: Omit<ExtensionPackageRegistration, "path">,
  ): Promise<PluginCatalogRecord>;
  remove(id: string): Promise<void>;
  resolve(): ExtensionSource[];
};
