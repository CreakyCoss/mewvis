import { AsyncLocalStorage } from "node:async_hooks";
import { isDeepStrictEqual } from "node:util";
import {
  serviceMethodKey,
  serviceMethodSchema,
  serviceRequestSchema,
  type Json,
  type PluginDescriptor,
  type ReadMethod,
  type ServiceFailure,
  type ServiceMethod,
} from "@mewvis/plugin-contracts";
import { planPluginBindings, type ContributionRef, type PluginCatalog } from "./catalog.js";

// Only the host sees this identity. One scope represents one user and target (e.g. a session).
export type ReadPrincipal = ContributionRef & { installationId: string; scope: string };
export type ReadOutcome<O extends Json> = { ok: true; value: O } | ServiceFailure;
export interface ReadClient<O extends Json> {
  supports(method: ServiceMethod): boolean;
  call(request: unknown, signal?: AbortSignal): Promise<ReadOutcome<O>>;
  close(): void;
}
export type ReadProvider<I extends Json> = {
  installationId: string;
  signal: AbortSignal;
  read(input: I, context: { resource: string; signal: AbortSignal }): Promise<unknown>;
};
export type ReadOptions<I extends Json, O extends Json> = {
  catalog: PluginCatalog;
  provider: ContributionRef;
  method: ReadMethod<I, O>;
  resource(input: I): string;
  matches(input: I, value: O): boolean;
  audit?(event: {
    requestId: string;
    consumer: ContributionRef;
    method: ServiceMethod;
    code: "OK" | ServiceFailure["code"];
    durationMs: number;
  }): void;
};

const executing = new AsyncLocalStorage<boolean>();
const identity = ({ packageId, localId, installationId, scope }: ReadPrincipal) => {
  const parts = [packageId, localId, installationId, scope];
  if (parts.some((part) => typeof part !== "string" || !part.trim())) throw new Error("Incomplete service identity");
  return JSON.stringify(parts);
};
const same = (a: ContributionRef, b: ContributionRef) => a.packageId === b.packageId && a.localId === b.localId;
const messages = {
  DENIED: "未授权",
  REVOKED: "授权或连接已失效",
  UNAVAILABLE: "服务不可用",
  INCOMPATIBLE: "服务版本或方法不兼容",
  INVALID_REQUEST: "请求无效",
  INVALID_RESULT: "服务结果无效",
  CANCELLED: "调用已取消",
  TIMEOUT: "服务响应超时",
  FAILED: "服务调用失败",
};
const failure = (code: ServiceFailure["code"]): ServiceFailure => ({
  ok: false,
  code,
  message: messages[code],
  retryable: code === "TIMEOUT" || code === "UNAVAILABLE" || code === "FAILED",
});

export type PageAccess = {
  allows(input: Json): boolean;
  received(output: Json): void;
};
type Grant = { resources: Set<string>; lifetime: AbortController; access?: PageAccess };

/** One reviewed read method in one provider scope. Only the returned client crosses the consumer boundary. */
export class ReadService<I extends Json, O extends Json> {
  private readonly grants = new Map<string, Grant>();
  private catalog: PluginCatalog;
  private binding?: { provider: ReadProvider<I>; lifetime: AbortController };
  private disposed = false;

  constructor(private readonly options: ReadOptions<I, O>) {
    const { catalog, provider, method } = options;
    this.catalog = structuredClone(catalog);
    const source = catalog.packages
      .find((p) => p.packageId === provider.packageId)
      ?.contributions.find((c) => c.localId === provider.localId);
    if (
      source?.kind !== "service" ||
      source.service !== method.ref.service ||
      source.major !== method.ref.major ||
      !source.methods.includes(method.ref.method) ||
      !catalog.contributions.some((c) => same(c, provider) && !c.blocked)
    ) {
      throw new Error("Read method has no eligible provider");
    }
  }

  private eligible(catalog: PluginCatalog, consumer: ContributionRef) {
    const { provider, method } = this.options;
    const key = serviceMethodKey(method.ref);
    return catalog.contributions.some(
      (c) =>
        same(c, consumer) &&
        !c.blocked &&
        c.kind !== "service" &&
        c.bindings.some((b) => same(b.provider, provider) && serviceMethodKey(b.method) === key),
    );
  }

  private findPage(catalog: PluginCatalog, applicationId: string) {
    const pkg = catalog.packages.find((p) => p.applicationId === applicationId);
    const page = catalog.contributions.find((c) => c.packageId === pkg?.packageId && c.kind === "app");
    if (!page || !this.eligible(catalog, page)) return;
    return { packageId: page.packageId, localId: page.localId };
  }

  page(applicationId: string) {
    return this.findPage(this.catalog, applicationId);
  }

  // A reviewed page can be discovered after the first chat call. Only add new
  // page dependencies. Never replace an existing identity or issue a grant here.
  addPages(pages: readonly PluginDescriptor[]) {
    if (this.disposed) throw new Error("Service disposed");
    const added = pages.filter((page) => !this.catalog.packages.some((p) => isDeepStrictEqual(p, page)));
    if (!added.length) return;
    if (added.some((p) => p.contributions.length !== 1 || p.contributions[0].kind !== "app"))
      throw new Error("Expected an application page");
    const next = planPluginBindings([...this.catalog.packages, ...added], this.catalog.methods);
    if (added.some((p) => !p.applicationId || !this.findPage(next, p.applicationId)))
      throw new Error("Page has no declared read binding");
    this.catalog = next;
  }

  bind(provider: ReadProvider<I>) {
    if (this.disposed || !provider.installationId.trim() || provider.signal.aborted)
      throw new Error("Invalid provider binding");
    const previous = this.binding;
    if (previous?.provider.installationId !== provider.installationId) this.clearGrants();
    const lifetime = new AbortController();
    this.binding = {
      provider: {
        installationId: provider.installationId,
        signal: provider.signal,
        read: provider.read.bind(provider),
      },
      lifetime,
    };
    previous?.lifetime.abort();
    const stop = () => lifetime.abort();
    provider.signal.addEventListener("abort", stop, { once: true, signal: lifetime.signal });
  }

  grant(principal: ReadPrincipal, resources: readonly string[]) {
    const key = identity(principal);
    if (!this.binding || this.binding.lifetime.signal.aborted || !this.eligible(this.catalog, principal)) {
      throw new Error("No declared read binding for this consumer");
    }
    if (!resources.length || resources.some((r) => typeof r !== "string" || !r.trim() || r.length > 512))
      throw new Error("Invalid resource grant");
    const previous = this.grants.get(key);
    this.grants.set(key, { resources: new Set(resources), lifetime: new AbortController() });
    previous?.lifetime.abort();
  }

  grantPage(principal: ReadPrincipal, access: PageAccess) {
    const key = identity(principal);
    const page = this.catalog.contributions.find(c => same(c, principal) && c.kind === "app");
    if (!page || !this.binding || this.binding.lifetime.signal.aborted || !this.eligible(this.catalog, principal))
      throw new Error("Page has no declared read binding");
    this.revoke(principal);
    this.grants.set(key, { resources: new Set(), lifetime: new AbortController(), access });
  }

  revoke(principal: ReadPrincipal) {
    const key = identity(principal);
    const grant = this.grants.get(key);
    this.grants.delete(key);
    grant?.lifetime.abort();
  }

  connect(principal: ReadPrincipal): ReadClient<O> {
    const key = identity(principal);
    const consumer = { packageId: principal.packageId, localId: principal.localId };
    const binding = this.binding;
    const connection = new AbortController();
    const active = new Set<string>();
    const { method, resource, audit } = this.options;
    const live = () => binding && !binding.lifetime.signal.aborted && !connection.signal.aborted;
    const compatible = (ref: ServiceMethod) => serviceMethodKey(ref) === serviceMethodKey(method.ref);
    const call = async (raw: unknown, signal?: AbortSignal): Promise<ReadOutcome<O>> => {
      if (!binding) return failure("UNAVAILABLE");
      if (!live()) return failure("REVOKED");
      if (executing.getStore()) return failure("DENIED");
      const grant = this.grants.get(key);
      if (!grant) return failure("DENIED");
      const envelope = serviceRequestSchema.safeParse(raw);
      if (!envelope.success) return failure("INVALID_REQUEST");
      if (!compatible(envelope.data)) return failure("INCOMPATIBLE");
      const request = method.request.safeParse(envelope.data);
      if (!request.success) return failure("INVALID_REQUEST");
      const { requestId, input } = request.data;
      let ref: string;
      try {
        ref = resource(input);
      } catch {
        return failure("INVALID_REQUEST");
      }
      if (!(grant.access ? grant.access.allows(input) : grant.resources.has(ref))) return failure("DENIED");
      if (active.has(requestId)) return failure("INVALID_REQUEST");
      if (signal?.aborted) return failure("CANCELLED");
      active.add(requestId);
      const started = Date.now();
      const lifetime = AbortSignal.any([binding.lifetime.signal, connection.signal, grant.lifetime.signal]);
      try {
        const outcome = await this.execute(binding.provider, input, ref, lifetime, signal);
        try {
          audit?.({
            requestId,
            consumer,
            method: method.ref,
            code: outcome.ok ? "OK" : outcome.code,
            durationMs: Date.now() - started,
          });
        } catch {
          /* Observers cannot affect delivery. */
        }
        if (lifetime.aborted) return failure("REVOKED");
        if (signal?.aborted) return failure("CANCELLED");
        if (outcome.ok) grant.access?.received(outcome.value);
        return outcome;
      } finally {
        active.delete(requestId);
      }
    };
    return Object.freeze({
      supports: (ref: ServiceMethod) =>
        !!live() && this.grants.has(key) && serviceMethodSchema.safeParse(ref).success && compatible(ref),
      call,
      close: () => connection.abort(),
    });
  }

  private async execute(
    provider: ReadProvider<I>,
    input: I,
    resource: string,
    lifetime: AbortSignal,
    caller?: AbortSignal,
  ): Promise<ReadOutcome<O>> {
    const { method, matches } = this.options;
    const timeout = new AbortController();
    const timer = setTimeout(() => timeout.abort(), method.limits.timeoutMs);
    const signal = AbortSignal.any([lifetime, timeout.signal, ...(caller ? [caller] : [])]);
    const cancelled = () => failure(lifetime.aborted ? "REVOKED" : timeout.signal.aborted ? "TIMEOUT" : "CANCELLED");
    let notify!: () => void;
    const stopped = new Promise<void>((resolve) => {
      notify = resolve;
    });
    signal.addEventListener("abort", notify, { once: true });
    try {
      signal.throwIfAborted();
      const pending = executing.run(true, () => provider.read(structuredClone(input), { resource, signal }));
      const result = await Promise.race([pending, stopped]);
      if (signal.aborted) return cancelled();
      const parsed = method.result.safeParse(result);
      if (!parsed.success) return failure("INVALID_RESULT");
      if (!parsed.data.ok) return failure(parsed.data.code);
      return matches(input, parsed.data.value) ? parsed.data : failure("INVALID_RESULT");
    } catch {
      return signal.aborted ? cancelled() : failure("FAILED");
    } finally {
      clearTimeout(timer);
      signal.removeEventListener("abort", notify);
    }
  }

  dispose() {
    this.disposed = true;
    this.binding?.lifetime.abort();
    this.clearGrants();
  }

  private clearGrants() {
    for (const grant of this.grants.values()) grant.lifetime.abort();
    this.grants.clear();
  }
}
