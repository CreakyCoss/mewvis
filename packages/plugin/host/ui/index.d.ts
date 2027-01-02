import type { UIContribution } from "./protocol/contracts.js";

/** UI module: typed contributions and scoped browser views. */
export interface UIModuleManifest {
  /** Compiled session sidebars only. The host rejects this on installed packages. */
  native?: true;
  /** Optional features of a compiled, bundled workspace view. */
  workspace?: { actions?: true; fileDecorations?: true };
  /** Required for sandboxed browser views. */
  entry?: string;
  contributions: UIContribution[];
}

export * from "./protocol/contracts.js";
export * from "./protocol/browser.js";
