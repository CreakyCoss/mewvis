import {
  KNOWLEDGE_PROTOCOL_VERSION,
  type KnowledgeMetadata,
  type KnowledgeJsonValue,
  type KnowledgeErrorCode,
  type KnowledgeAttachmentByteGateway,
  type KnowledgeCapabilities,
  type KnowledgeFilter,
  type KnowledgeInput,
  type KnowledgeMethod,
  type KnowledgeOutput,
  type KnowledgeTransport,
} from "./contracts.js";
import {
  isKnowledgeMethod,
  parseKnowledgeResponse,
} from "./internal/protocol.js";
import { KnowledgeError } from "./errors.js";
function fail(code: KnowledgeErrorCode, message: string): never {
  throw new KnowledgeError({ code, message });
}
export interface KnowledgeProvider {
  readonly transport: KnowledgeTransport;
  /** When known at construction, bound both service and per-base method advertisements. */
  readonly methods?: readonly KnowledgeMethod[];
  /** Optional isolated access to transient resources. The key is opaque and scoped to this service lifetime. */
  forSubject?(key: string): KnowledgeTransport;
  readonly bytes?: KnowledgeAttachmentByteGateway;
  /** Authenticated HTTP channel for host grants only. */
  transfer?(
    token: string,
    body: File | undefined,
    signal: AbortSignal,
  ): Promise<Response>;
  close?(): Promise<void>;
}

export interface KnowledgeHandlerContext {
  readonly signal: AbortSignal;
  /** Opaque, per-instance namespace for temporary uploads, never an upstream credential. */
  readonly subjectKey: string;
  /** Namespaced by the host before dispatch. Only supplied for mutations. */
  readonly idempotencyKey?: string;
  /** Use for bases with the same capabilities as the service. */
  readonly capabilities: KnowledgeCapabilities;
}

type Operation = Exclude<KnowledgeMethod, "service.describe">;
type Handler<M extends Operation> = (
  params: KnowledgeInput<M>,
  context: KnowledgeHandlerContext,
) => KnowledgeOutput<M> | Promise<KnowledgeOutput<M>>;

export type KnowledgeHandlers = { readonly [M in Operation]?: Handler<M> };

export interface KnowledgeProviderDefinition extends Pick<
  KnowledgeProvider,
  "bytes" | "close"
> {
  readonly serviceId: string;
  readonly capabilities?: Partial<Omit<KnowledgeCapabilities, "methods">>;
  readonly handlers: KnowledgeHandlers;
}

/** Trusted business callbacks return v2 values. The service owns the RPC envelope and authorization. */
export function defineKnowledgeProvider(
  definition: KnowledgeProviderDefinition,
): KnowledgeProvider {
  const handlers = { ...definition.handlers };
  const methods: KnowledgeMethod[] = ["service.describe"];
  for (const name of Object.keys(handlers)) {
    if (
      !isKnowledgeMethod(name) ||
      name === "service.describe" ||
      typeof handlers[name] !== "function"
    )
      fail("INVALID_ARGUMENT", "Invalid knowledge operation handler");
    methods.push(name);
  }
  const description = parseKnowledgeResponse(
    "service.describe",
    {
      version: KNOWLEDGE_PROTOCOL_VERSION,
      ok: true,
      value: {
        protocolVersion: KNOWLEDGE_PROTOCOL_VERSION,
        serviceId: definition.serviceId,
        capabilities: {
          searchModes: [],
          filterOperators: [],
          idempotency: false,
          ...definition.capabilities,
          methods,
        },
      },
    },
    { stripUnknown: true },
  );
  if (!description.ok)
    return fail("INVALID_ARGUMENT", "Invalid knowledge provider");
  const capabilities = description.value.capabilities;
  function checkFilter(filter: KnowledgeFilter) {
    if (!capabilities.filterOperators.includes(filter.operator))
      fail("NOT_SUPPORTED", "Unsupported search filter");
    if ("conditions" in filter) filter.conditions.forEach(checkFilter);
    if ("condition" in filter) checkFilter(filter.condition);
  }
  const forSubject = (subjectKey: string): KnowledgeTransport => ({
    version: KNOWLEDGE_PROTOCOL_VERSION,
    async request(input, options) {
      if (input.method === "service.describe") return description;
      // Method and params are the matching pair in the validated discriminated request.
      const handler = handlers[input.method] as Handler<Operation> | undefined;
      if (!handler)
        return fail("NOT_SUPPORTED", "Knowledge operation is unavailable");
      if (input.idempotencyKey && !capabilities.idempotency)
        return fail("NOT_SUPPORTED", "Idempotent requests are unavailable");
      if (input.method === "search") {
        const { mode, filter, limit } = input.params;
        if (mode && mode !== "auto" && !capabilities.searchModes.includes(mode))
          fail("NOT_SUPPORTED", "Unsupported search mode");
        if (filter) checkFilter(filter);
        if (
          limit &&
          limit > (capabilities.limits?.maxSearchResults ?? Infinity)
        )
          fail("INVALID_ARGUMENT", "Too many search results");
      }
      const value = await handler(input.params, {
        signal: options?.signal ?? new AbortController().signal,
        subjectKey,
        capabilities,
        ...(input.idempotencyKey
          ? { idempotencyKey: input.idempotencyKey }
          : {}),
      });
      return { version: KNOWLEDGE_PROTOCOL_VERSION, ok: true, value };
    },
  });
  return {
    transport: forSubject("direct"),
    methods: Object.freeze(methods),
    forSubject,
    ...(definition.bytes ? { bytes: definition.bytes } : {}),
    ...(definition.close ? { close: () => definition.close!() } : {}),
  };
}

export interface ConfigurationSchema {
  readonly type: "object";
  readonly properties: Readonly<Record<string, ConfigurationField>>;
  readonly additionalProperties: false;
  readonly required?: readonly string[];
}
export type ConfigurationField = {
  readonly title?: string;
  readonly description?: string;
  readonly default?: KnowledgeJsonValue;
  readonly writeOnly?: boolean;
} & (
  | ConfigurationSchema
  | {
      readonly type: "array";
      readonly items: ConfigurationField;
      readonly minItems?: number;
    }
  | {
      readonly type: "integer" | "number";
      readonly minimum?: number;
      readonly maximum?: number;
    }
  | { readonly type: "boolean" }
  | {
      readonly type: "string";
      readonly enum?: readonly string[];
      readonly minLength?: number;
      readonly format?: "uri";
    }
);
export interface KnowledgeProviderDescriptor {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly configSchema: ConfigurationSchema;
}
export interface KnowledgeDriver extends KnowledgeProviderDescriptor {
  connect(
    config: KnowledgeMetadata,
  ): KnowledgeProvider | Promise<KnowledgeProvider>;
}
export interface KnowledgeConnectionOptions {
  readonly provider: string;
  readonly config: KnowledgeMetadata;
}

// 服务端注册表与 SDK 复用同一套参数规则。
export {
  parseProviderDescriptor,
  validate as validateProviderConfig,
} from "./internal/schema.js";
