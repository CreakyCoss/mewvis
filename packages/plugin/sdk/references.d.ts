import type { ApplicationService } from "./services.js";
export interface ReferenceLevel {
  label: string;
  /** Local read method returning an array or a named collection. */
  method: string;
  collection?: string;
  value: string;
  title: string;
  /** Pass the previously verified parent ID to the next chooser. */
  parentField?: string;
}
export interface PluginReference {
  id: string;
  label: string;
  description?: string;
  icon?: "app" | "rss" | "book" | "folder" | "database";
  keywords?: readonly string[];
  services: readonly string[];
  levels?: readonly ReferenceLevel[];
}
export declare function defineReferences<T extends readonly PluginReference[]>(
  references: T,
): T;
export declare function validateReferences(
  value: unknown,
  methods: readonly ApplicationService[],
): readonly PluginReference[];
