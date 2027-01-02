import {
  readBindingSchema,
  readInvocationSchema,
  serviceMethodKey,
  serviceMethodSchema,
  type Json,
  type ReadBinding,
} from "@mewvis/plugin-contracts";

type Reader = {
  method: unknown;
  read(
    input: Json,
    context: { resource: string; signal: AbortSignal },
  ): Promise<unknown>;
};

const error = (code: string) => ({
  ok: false,
  code,
  message: "",
  retryable: false,
});

/** Only Server can select a provider. The application gets a single input, resource and cancellation signal. */
export class PluginReads {
  private readonly running = new Map<string, AbortController>();
  private readonly bindings = new Map<
    string,
    { app: string; version: string; reader: Reader }
  >();

  bind(raw: unknown, lookup: (binding: ReadBinding) => unknown) {
    const binding = readBindingSchema.parse(raw);
    const provided = lookup(binding);
    const key = serviceMethodKey(binding.method);
    const readers = (Array.isArray(provided) ? provided : [provided]).filter(
      (entry): entry is Reader => {
        const method = serviceMethodSchema.safeParse(entry?.method);
        return method.success && serviceMethodKey(method.data) === key;
      },
    );
    if (readers.length !== 1 || typeof readers[0].read !== "function")
      return false;
    this.bindings.set(key, {
      app: binding.applicationId,
      version: binding.version,
      reader: readers[0],
    });
    return true;
  }

  async invoke(id: string, raw: unknown) {
    const parsed = readInvocationSchema.safeParse(raw);
    if (!parsed.success || this.running.has(id))
      return error("INVALID_REQUEST");
    const { applicationId, version, method, input, resource, timeoutMs } =
      parsed.data;
    const binding = this.bindings.get(serviceMethodKey(method));
    if (
      !binding ||
      binding.app !== applicationId ||
      binding.version !== version
    )
      return error("UNAVAILABLE");
    const controller = new AbortController();
    const signal = controller.signal;
    this.running.set(id, controller);
    const timer = setTimeout(() => controller.abort("TIMEOUT"), timeoutMs);
    const stopped = new Promise<void>((resolve) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });
    try {
      const value = await Promise.race([
        binding.reader.read(input, { resource, signal }),
        stopped,
      ]);
      return signal.aborted ? error(signal.reason) : { ok: true, value };
    } catch {
      return error(signal.aborted ? signal.reason : "FAILED");
    } finally {
      clearTimeout(timer);
      this.running.delete(id);
    }
  }

  cancel(id: string) {
    this.running.get(id)?.abort("CANCELLED");
  }

  clear() {
    this.bindings.clear();
    for (const controller of this.running.values()) controller.abort("REVOKED");
  }
}
