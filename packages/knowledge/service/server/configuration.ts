import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { KnowledgeError } from "@mewvis/knowledge-sdk";
import { registry, type ProviderRegistry } from "../index.js";
import type { KnowledgeConnectionOptions } from "@mewvis/knowledge-sdk";

/** Only trusted startup code reads configuration. Adapter options are never interpreted as paths. */
export async function loadKnowledgeConfiguration(
  file: string,
  providers: ProviderRegistry = registry,
): Promise<KnowledgeConnectionOptions> {
  if (typeof file !== "string" || !file.trim())
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message: "请指定知识库配置文件。",
    });
  const path = resolve(file);
  let raw: unknown;
  try {
    raw = JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message:
        error instanceof SyntaxError
          ? "知识库配置文件不是有效的 JSON。"
          : "无法读取知识库配置文件。",
    });
  }
  return providers.parse(raw, dirname(path));
}

/** Opt in only for a server-owned configuration file, never for a connection sent by the browser. */
export function knowledgeEnvironmentCredentials(
  environment: NodeJS.ProcessEnv,
) {
  return (reference: string) => {
    const secret =
      Object.hasOwn(environment, reference) && environment[reference];
    if (!secret)
      throw new KnowledgeError({
        code: "UNAUTHENTICATED",
        message: "Knowledge credential environment reference is not configured",
      });
    return secret;
  };
}
