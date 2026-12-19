import { Knowledge } from "@mewvis/knowledge-sdk";
import type { KnowledgeAppProps } from "../index.js";

export async function standalone(
  token: string,
  signal?: AbortSignal,
): Promise<KnowledgeAppProps> {
  const knowledge = await Knowledge.connect({
    endpoint: location.origin,
    token,
    ...(signal ? { signal } : {}),
  });
  // Embedded webviews may block third-party storage. Preferences are optional.
  try {
    return { knowledge, preferences: localStorage };
  } catch {
    return { knowledge };
  }
}
