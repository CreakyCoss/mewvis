import type { MewvisToolRisk, MewvisToolScope } from "@mewvis/plugin-sdk";

export type RuntimeApplication = Readonly<{
  id: string;
  entry: string;
  packageRoot: string;
  config?: Record<string, unknown> | null;
}>;

export type ApplicationToolSchema = Readonly<{
  name: string;
  description: string;
  risk?: MewvisToolRisk;
  scope?: MewvisToolScope;
  parameters: unknown;
}>;

export type ApplicationToolCall = Readonly<{
  callId: string;
  name: string;
  arguments: unknown;
  signal?: AbortSignal;
}>;

export type ApplicationToolResult = Readonly<{
  isError: boolean;
  error: { message: string };
  value: unknown;
  content: readonly unknown[];
  meta?: unknown;
  additionalContexts?: unknown;
  concludesTurn?: boolean;
}>;

export type ApplicationSkillViewOptions = Readonly<{
  cwd?: string;
}>;

export type ApplicationSkillSummary = Readonly<{
  name: string;
  [key: string]: unknown;
}>;

export type ApplicationSkillDefinition = Readonly<{
  name: string;
  description: string;
  content: string;
  provider: string;
  path?: string;
  resourceBase?: { kind: string; path: string };
  invocation: { modelInvocable: boolean };
  [key: string]: unknown;
}>;

/** Serializable declarations from an already loaded application. No module entrypoints cross into Agent. */
export type ApplicationRuntimeResources = Readonly<{
  id: string;
  tools: readonly ApplicationToolSchema[];
  skills: readonly {
    name: string;
    description: string;
    content: string;
    modelInvocable: boolean;
    baseDir?: string;
  }[];
}>;
