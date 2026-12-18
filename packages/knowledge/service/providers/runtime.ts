import {
  KnowledgeError,
  type KnowledgeMetadata,
  type KnowledgeProvider,
} from "@mewvis/knowledge-sdk";
import { freeze } from "@mewvis/knowledge-sdk/validation";
import type {
  KnowledgeService,
  KnowledgeServiceOptions,
  ServiceProvider,
  ProviderContext,
} from "../index.js";
import { fail } from "../util.js";
import { createKnowledgeProviderService } from "./adapter.js";

function bindCredential(
  reference: string,
  resolve: KnowledgeServiceOptions["resolveCredential"],
) {
  if (!resolve)
    return fail(
      "UNAUTHENTICATED",
      "Knowledge provider needs a credential resolver",
    );
  return async () => {
    try {
      const secret = await resolve(reference);
      if (typeof secret === "string" && secret.trim()) return secret;
    } catch {
      // Credential stores can include paths and secrets in exceptions.
    }
    return fail(
      "UNAUTHENTICATED",
      "Knowledge provider credential is unavailable",
    );
  };
}

/** SDK and browser connections receive only public fields. Only trusted startup supplies deployment settings. */
export async function openProvider(
  definition: ServiceProvider,
  config: KnowledgeMetadata,
  options: KnowledgeServiceOptions,
  deployment?: { reference?: string; transferOrigins?: readonly string[] },
): Promise<KnowledgeService> {
  const settings = { ...config };
  const field = definition.credentialField;
  const secret = field && settings[field];
  if (field) delete settings[field];
  const credential = deployment?.reference
    ? bindCredential(deployment.reference, options.resolveCredential)
    : typeof secret === "string"
      ? async () => secret
      : undefined;
  const context: ProviderContext = Object.freeze({
    fetch: options.fetch ?? globalThis.fetch,
    ...(credential ? { credential } : {}),
    transferOrigins: deployment?.transferOrigins ?? Object.freeze([]),
    // Never give a factory access to the registry or an unbound credential resolver.
    get resources() {
      const { embedding, fileParser, chunking, limits, attachments } = options;
      return {
        ...(embedding ? { embedding } : {}),
        ...(fileParser ? { fileParser } : {}),
        ...(chunking ? { chunking } : {}),
        ...(limits ? { limits } : {}),
        ...(attachments ? { attachments } : {}),
      };
    },
  });
  let instance: KnowledgeProvider | KnowledgeService | undefined;
  try {
    instance = await definition.create(freeze(settings), context);
    if (
      instance &&
      "createTransport" in instance &&
      typeof instance.createTransport === "function" &&
      typeof instance.createAttachmentGateway === "function" &&
      typeof instance.close === "function"
    )
      return instance;
    return createKnowledgeProviderService(instance, context.transferOrigins);
  } catch (error) {
    if (typeof instance?.close === "function") {
      try {
        await instance.close();
      } catch {
        /* Preserve the original initialization error. */
      }
    }
    if (error instanceof KnowledgeError) throw error;
    return fail("UNAVAILABLE", "Knowledge provider initialization failed");
  }
}
