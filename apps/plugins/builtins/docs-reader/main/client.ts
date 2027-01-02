import { getApplicationHost } from "@mewvis/plugin-sdk/browser";

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
export const execute = async <T>(name: string, args: Record<string, string> = {}) =>
  (await getApplicationHost().executeTool<T>(name, args)).value;
