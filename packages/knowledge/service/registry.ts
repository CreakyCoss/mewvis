import { copyJson, freeze } from "@mewvis/knowledge-sdk/validation";
import type {
  KnowledgeProvider,
  ConfigurationSchema,
} from "@mewvis/knowledge-sdk";
import { KnowledgeError, type KnowledgeMetadata } from "@mewvis/knowledge-sdk";
import {
  isKnowledgeAdapterId,
  type KnowledgeAdapterConfiguration,
} from "./configuration.js";
import type { KnowledgeServiceOptions } from "./types.js";
import { fail } from "./util.js";
import { createKnowledgeProviderService } from "./providers/adapter.js";
import { httpSearchAdapter } from "./providers/http-search/index.js";

import { weknoraAdapter } from "./providers/weknora/index.js";
export interface KnowledgeAdapterContext {
  readonly endpoint?: string;
  readonly options: KnowledgeMetadata;
  readonly fetch: typeof globalThis.fetch;
  /** Bound to this configuration's credentialRef. Resolve on each request to allow rotation. */
  readonly credential?: () => Promise<string>;
}

export interface KnowledgeAdapter {
  readonly id: string;
  readonly name?: string;
  /** Only adapters declaring a public configuration schema participate in SDK discovery. */
  readonly configSchema?: ConfigurationSchema;
  readonly allowBrowserConnections?: boolean;
  /** Return a new instance. The service owns it until shutdown. */
  readonly create: (
    context: KnowledgeAdapterContext,
  ) => KnowledgeProvider | Promise<KnowledgeProvider>;
}

export interface KnowledgeAdapterRegistry {
  readonly ids: readonly string[];
  get(id: string): KnowledgeAdapter | undefined;
}

/** Snapshot trusted factories per deployment. Never resolve a module or global variable from JSON. */
export function createKnowledgeAdapterRegistry(
  adapters: readonly KnowledgeAdapter[] = [],
): KnowledgeAdapterRegistry {
  const entries = new Map<string, KnowledgeAdapter>();
  for (const adapter of [httpSearchAdapter, weknoraAdapter, ...adapters]) {
    if (
      !isKnowledgeAdapterId(adapter?.id) ||
      typeof adapter.create !== "function"
    )
      fail("INVALID_ARGUMENT", "Invalid knowledge adapter registration");
    if (entries.has(adapter.id))
      fail("CONFLICT", "Duplicate knowledge adapter registration");
    entries.set(
      adapter.id,
      Object.freeze({
        id: adapter.id,
        ...(adapter.allowBrowserConnections
          ? { allowBrowserConnections: true }
          : {}),
        ...(adapter.name ? { name: adapter.name } : {}),
        ...(adapter.configSchema
          ? {
              configSchema: freeze(
                copyJson(adapter.configSchema, "INVALID_ARGUMENT"),
              ) as ConfigurationSchema,
            }
          : {}),
        create: adapter.create.bind(adapter),
      }),
    );
  }
  return Object.freeze({
    ids: Object.freeze([...entries.keys()]),
    get: (id: string) => entries.get(id),
  });
}

export const defaultKnowledgeAdapterRegistry = createKnowledgeAdapterRegistry();

function bindCredential(
  reference: string,
  resolve: KnowledgeServiceOptions["resolveCredential"],
) {
  if (!resolve)
    return fail(
      "UNAUTHENTICATED",
      "Knowledge adapter needs a credential resolver",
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
      "Knowledge adapter credential is unavailable",
    );
  };
}

export async function openKnowledgeAdapter(
  config: KnowledgeAdapterConfiguration,
  options: KnowledgeServiceOptions,
) {
  const registry = options.adapterRegistry ?? defaultKnowledgeAdapterRegistry;
  const adapter = registry.get(config.adapter);
  if (!adapter)
    return fail(
      "NOT_SUPPORTED",
      "Knowledge adapter is not registered: " + config.adapter,
    );
  const credential =
    config.credentialRef &&
    bindCredential(config.credentialRef, options.resolveCredential);
  let provider: KnowledgeProvider | undefined;
  try {
    provider = await adapter.create(
      Object.freeze({
        ...(config.endpoint ? { endpoint: config.endpoint } : {}),
        options: config.options ?? Object.freeze({}),
        fetch: options.fetch ?? globalThis.fetch,
        ...(credential ? { credential } : {}),
      }),
    );
    return createKnowledgeProviderService(provider, config.transferOrigins);
  } catch (error) {
    if (typeof provider?.close === "function") {
      try {
        await provider.close();
      } catch {
        /* Keep the original initialization error. */
      }
    }
    if (error instanceof KnowledgeError) throw error;
    return fail("UNAVAILABLE", "Knowledge adapter initialization failed");
  }
}
