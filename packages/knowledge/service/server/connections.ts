import { randomUUID } from "node:crypto";
import {
  createKnowledgeSDK,
  KnowledgeError,
  type ConfigurationField,
  type KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import {
  registry,
  type KnowledgeServiceOptions,
  type KnowledgeService,
} from "../index.js";
import { openProvider } from "../providers/runtime.js";

function invalid(message: string): never {
  throw new KnowledgeError({ code: "INVALID_ARGUMENT", message });
}

/** The SDK already validated the shape. Apply the browser transport policy to every URL. */
function checkBrowserAddresses(
  field: ConfigurationField,
  value: unknown,
): void {
  if (value === undefined) return;
  if (field.type === "object") {
    for (const [key, child] of Object.entries(field.properties))
      checkBrowserAddresses(child, (value as KnowledgeMetadata)[key]);
  } else if (field.type === "array" && Array.isArray(value)) {
    for (const entry of value) checkBrowserAddresses(field.items, entry);
  } else if (field.type === "string" && field.format === "uri") {
    const url = new URL(value as string);
    if (
      url.protocol !== "https:" &&
      !(
        url.protocol === "http:" &&
        ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
      )
    )
      invalid("本机可用 HTTP，远端请使用 HTTPS。");
  }
}

/** Only the local, unrestricted standalone UI may open connections. Never resolve a browser-supplied env name. */
export function connectionSessions(
  primary: KnowledgeService,
  delegated: boolean,
  enabled: boolean,
  options?: KnowledgeServiceOptions,
) {
  const providers = options?.registry ?? registry;
  const drivers = enabled
    ? providers
        .drivers(options)
        .filter(
          (driver) =>
            providers.get(driver.id)?.allowBrowserConnections === true,
        )
    : [];
  const sdk = createKnowledgeSDK(drivers);
  const sessions = new Map<
    string,
    { service: KnowledgeService; last: number }
  >();
  const expired = () => Date.now() - 60 * 60_000;
  function release(id: string) {
    const entry = sessions.get(id);
    sessions.delete(id);
    return entry?.service.close();
  }
  const timer = setInterval(() => {
    for (const [id, entry] of sessions)
      if (entry.last < expired()) void release(id);
  }, 60_000);
  timer.unref();
  let closed = false;
  return {
    select(id: string | string[] | undefined, forwarded: boolean) {
      if (forwarded && (delegated || id !== undefined))
        invalid("不能重复转发知识库请求。");
      if (id === undefined) return primary;
      const entry = typeof id === "string" ? sessions.get(id) : undefined;
      if (!entry || entry.last < expired())
        throw new KnowledgeError({
          code: "NOT_READY",
          message: "连接已过期，请重新连接。",
        });
      entry.last = Date.now();
      return entry.service;
    },
    async manage(raw: unknown, signal: AbortSignal) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        return invalid("无效的连接请求。");
      const { action, provider, config, id } = raw as Record<string, unknown>;
      if (action === "info") return { enabled, providers: sdk.listProviders() };
      if (!enabled)
        throw new KnowledgeError({
          code: "PERMISSION_DENIED",
          message: "仅本机独立应用可管理连接。",
        });
      if (action === "close" && typeof id === "string") {
        await release(id);
        return { closed: true };
      }
      if (action !== "test" && action !== "connect")
        return invalid("未知操作。");
      const driver = drivers.find((entry) => entry.id === provider);
      if (
        !driver ||
        Object.keys(raw).some(
          (key) => !["action", "provider", "config"].includes(key),
        )
      )
        return invalid("不支持的服务配置。");
      const resolved = sdk.validateConfig({
        provider: driver.id,
        config: config as KnowledgeMetadata,
      });
      const definition = providers.get(driver.id)!;
      checkBrowserAddresses(driver.configSchema, resolved);
      const secret = definition.credentialField
        ? resolved[definition.credentialField]
        : undefined;
      if (
        secret !== undefined &&
        (typeof secret !== "string" || !/^[!-~]{1,4096}$/.test(secret))
      )
        return invalid("访问令牌格式错误。");
      const service = await openProvider(definition, resolved, {
        fetch: options?.fetch ?? globalThis.fetch,
      });
      let kept = false;
      try {
        const opts = { signal, timeoutMs: 8000 };
        const description = await service.service.describe(opts);
        if (!description.capabilities.methods.includes("bases.list"))
          return invalid("当前服务未提供知识库目录。");
        const probe = await service.service.probe(opts);
        if (probe.status === "unavailable")
          return invalid("目标服务暂不可用。");
        const bases = await service.bases.list({ limit: 1 }, opts);
        const info = {
          status: probe.status,
          firstBase: bases.items[0]?.name,
          methods: description.capabilities.methods,
        };
        if (action === "test") return info;
        signal.throwIfAborted();
        if (closed || sessions.size >= 64)
          throw new KnowledgeError({
            code: "UNAVAILABLE",
            message: "连接数量达到上限。",
          });
        const key = randomUUID();
        sessions.set(key, { service, last: Date.now() });
        kept = true;
        return { ...info, id: key };
      } finally {
        if (!kept) await service.close();
      }
    },
    async close() {
      closed = true;
      clearInterval(timer);
      await Promise.all([...sessions.keys()].map(release));
    },
  };
}
