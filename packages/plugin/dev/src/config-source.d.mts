import type ts from "typescript";
import type { PluginConfig } from "@mewvis/plugin-dev";
export function parseConfig(
  compiler: typeof ts,
  source: string,
): {
  file: ts.SourceFile;
  object: ts.ObjectLiteralExpression;
  config: PluginConfig;
};
export function parseDeclaration(
  compiler: typeof ts,
  source: string,
  kind: "services" | "references",
): unknown;
