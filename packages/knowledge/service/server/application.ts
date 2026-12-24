import { timingSafeEqual } from "node:crypto";
import { homedir } from "node:os";
import { join, isAbsolute } from "node:path";
import type { IncomingMessage } from "node:http";
import {
  validateProviderConfig,
  type KnowledgeProviderConfig,
  type KnowledgeMetadata,
  type ConfigurationField,
  type KnowledgeJsonValue,
  type ConnectionProfile,
} from "@mewvis/knowledge-sdk";
import { isRecord } from "@mewvis/knowledge-sdk/validation";
import {
  registry,
  createKnowledgeService,
  type KnowledgeAccess,
  type KnowledgeService,
  type KnowledgeServiceOptions,
} from "../index.js";
import { fail } from "../util.js";
import type { StoredConnection } from "../storage/connections.js";
import { openProvider } from "../providers/runtime.js";
import {
  nativeDirectoryPicker,
  type DirectoryPicker,
} from "./directory-picker.js";
import { checkBrowserAddresses } from "./connections.js";
import { loadKnowledgeConfiguration } from "./configuration.js";
import {
  createKnowledgeHttpServer,
  type KnowledgeHttpServer,
} from "./index.js";

export interface KnowledgeServerOptions {
  /** 固定连接默认只读。传入此目录可额外管理已保存的连接。 */
  readonly configDirectory?: string;
  /** 仅限本机可管理部署，false 可禁用原生目录弹窗。 */
  readonly directoryPicker?: DirectoryPicker | false;
  readonly configurationFile?: string;
  readonly access?: KnowledgeAccess;
  readonly allowedHosts?: readonly string[];
  readonly allowedOrigins?: readonly string[];
  readonly host?: string;
  readonly port?: number;
  readonly staticDirectory?: string;
  readonly frameOrigins?: readonly string[];
  readonly clientOrigins?: readonly string[];
  /** Optional per-process credential for trusted browser clients. */
  readonly clientToken?: string;
  readonly token?: string;
  /** 启动参数可额外提供一个只读的固定连接。 */
  readonly configuration?: KnowledgeProviderConfig;
  readonly serviceOptions?: KnowledgeServiceOptions;
}

function visible(
  rule: ConfigurationField,
  value: KnowledgeJsonValue,
): KnowledgeJsonValue {
  if (rule.type === "object") {
    const result: Record<string, KnowledgeJsonValue> = {};
    for (const [name, field] of Object.entries(rule.properties)) {
      const child = (value as KnowledgeMetadata)[name];
      if (!field.writeOnly && child !== undefined)
        result[name] = visible(field, child);
    }
    return result;
  }
  if (rule.type === "array" && Array.isArray(value))
    return rule.items.writeOnly ? [] : value.map((v) => visible(rule.items, v));
  return value;
}

export interface KnowledgeServer {
  readonly service: KnowledgeService | undefined;
  readonly server: KnowledgeHttpServer;
  close(): Promise<void>;
}

/** 一个端口管理多个已保存的连接。首次业务请求才打开供应商，配置列表不会占用数据目录。 */
export async function startKnowledgeServer(
  options: KnowledgeServerOptions = {},
): Promise<KnowledgeServer> {
  const host = options.host ?? "127.0.0.1";
  const local = ["127.0.0.1", "localhost", "::1"].includes(host);
  const token = options.token;
  if ((!local && !token) || (token !== undefined && !/^[!-~]+$/.test(token)))
    fail("INVALID_ARGUMENT", "非本机监听需要有效的访问令牌。");

  const clientOrigins = new Set(options.clientOrigins);
  if (
    options.clientToken !== undefined &&
    (!clientOrigins.size || !/^[!-~]+$/.test(options.clientToken))
  )
    fail("INVALID_ARGUMENT", "请指定有效的客户端来源及凭证。");
  const standard = token ? Buffer.from("Bearer " + token) : undefined;
  const browser = options.clientToken
    ? Buffer.from("Bearer " + options.clientToken)
    : standard;
  function authenticated(req: IncomingMessage) {
    const expected = clientOrigins.has(req.headers.origin ?? "")
      ? browser
      : standard;
    if (!expected) return true;
    const actual = Buffer.from(req.headers.authorization ?? "");
    return (
      expected.length === actual.length && timingSafeEqual(expected, actual)
    );
  }
  const providers = options.serviceOptions?.registry ?? registry;
  if (options.configuration && options.configurationFile !== undefined)
    fail("INVALID_ARGUMENT", "只能提供一份启动配置。");
  const configuration =
    options.configurationFile !== undefined
      ? await loadKnowledgeConfiguration(options.configurationFile, providers)
      : options.configuration;
  const managed =
    local &&
    !options.access &&
    !options.allowedHosts?.length &&
    !options.allowedOrigins?.length &&
    (!configuration || !!options.configDirectory);
  if (!managed && !configuration)
    fail("INVALID_ARGUMENT", "受限部署需要管理员指定固定连接。");
  const descriptors = providers.descriptors.filter(
    (p) => managed && providers.get(p.id)?.allowBrowserConnections,
  );
  const schemas = new Map(descriptors.map((p) => [p.id, p.configSchema]));
  const directory =
    options.configDirectory ?? join(homedir(), ".mewvis", "knowledge");
  const store = managed
    ? new (await import("../storage/connections.js")).ConnectionStore(directory)
    : undefined;
  const picker =
    managed && (options.directoryPicker ?? nativeDirectoryPicker());
  let picking = false;
  const primary: ConnectionProfile | undefined = configuration
    ? {
        id: "primary",
        name: "默认服务",
        provider: configuration.provider,
        config: {},
        readOnly: true,
      }
    : undefined;
  let service: KnowledgeService | undefined;
  const open = new Map<
    string,
    { version: string; instance: Promise<KnowledgeService> }
  >();
  let closed = false;
  function describe(saved: StoredConnection): ConnectionProfile {
    const { id, name, provider, config } = saved;
    const schema = schemas.get(provider);
    if (!schema) return { id, name, provider, config: {} };
    const configuredSecrets = Object.entries(schema.properties)
      .filter(([k, rule]) => rule.writeOnly && config[k] !== undefined)
      .map(([k]) => k);
    return {
      id,
      name,
      provider,
      config: visible(schema, config) as KnowledgeMetadata,
      configuredSecrets,
    };
  }
  async function release(id: string) {
    const current = open.get(id);
    open.delete(id);
    if (current) await (await current.instance.catch(() => undefined))?.close();
  }
  async function select(request: IncomingMessage): Promise<KnowledgeService> {
    const id = request.headers["x-knowledge-connection"] ?? "primary";
    if (typeof id !== "string") return fail("INVALID_ARGUMENT", "无效连接。");
    if (
      request.headers["x-knowledge-forwarded"] !== undefined &&
      (id !== "primary" ||
        providers.get(primary?.provider ?? "")?.forwardsRequests)
    )
      return fail("INVALID_ARGUMENT", "不能重复转发知识库请求。");
    if (id === "primary" && service) return service;
    if (!store || id === "primary")
      return fail("NOT_READY", "请先选择已配置的连接。");
    const saved = store.get(id);
    const existing = open.get(id);
    if (existing?.version === saved.version) return existing.instance;
    if (existing) {
      await release(id);
      return select(request);
    }
    const definition = providers.get(saved.provider);
    if (!definition || !schemas.has(saved.provider))
      return fail("NOT_SUPPORTED", "当前服务商不可用。");
    const instance = (async () => {
      const config = validateProviderConfig(
        definition.configSchema,
        saved.config,
      );
      await definition.checkLocalConfig?.(config);
      if (closed) return fail("UNAVAILABLE", "服务已关闭。");
      return openProvider(definition, config, {
        fetch: options.serviceOptions?.fetch ?? globalThis.fetch,
      });
    })();
    open.set(id, { version: saved.version, instance });
    try {
      return await instance;
    } catch (error) {
      if (open.get(id)?.instance === instance) open.delete(id);
      throw error;
    }
  }
  async function manage(raw: unknown, signal: AbortSignal, origin?: string) {
    if (
      !isRecord(raw) ||
      Object.keys(raw).some(
        (k) => !["action", "provider", "config", "id", "name"].includes(k),
      )
    )
      return fail("INVALID_ARGUMENT", "无效连接管理请求。");
    const { action, id, provider, name } = raw;
    if (action === "info") {
      const web = !options.staticDirectory
        ? "none"
        : origin && options.frameOrigins?.includes(origin)
          ? "embeddable"
          : "standalone";
      return {
        enabled: !!store,
        providers: descriptors,
        web,
        canSelectDirectory: !!picker,
      };
    }
    if (action === "list")
      return [
        ...(primary ? [primary] : []),
        ...(store?.list().map(describe) ?? []),
      ];
    if (action === "get" && id === "primary" && primary) return primary;
    if (id === "primary" && primary)
      return fail("PERMISSION_DENIED", "启动连接不可修改。");
    if (!store) return fail("PERMISSION_DENIED", "仅允许本机管理连接。");
    if (action === "selectDirectory") {
      if (Object.keys(raw).length !== 1)
        return fail("INVALID_ARGUMENT", "无效的目录选择请求。");
      if (!picker) return fail("NOT_SUPPORTED", "请手动输入服务端目录。");
      if (picking) return fail("CONFLICT", "已有目录选择窗口打开。");
      picking = true;
      try {
        const directory = await picker(signal);
        if (
          directory !== null &&
          (!isAbsolute(directory) || directory.includes("\0"))
        )
          throw Error();
        return { directory };
      } catch {
        if (signal.aborted) return fail("ABORTED", "已取消选择目录。");
        return fail(
          "UNAVAILABLE",
          "无法打开系统目录选择器，请手动输入服务端路径。",
        );
      } finally {
        picking = false;
      }
    }
    if (action === "get" && typeof id === "string")
      return describe(store.get(id));
    if (action === "remove" && typeof id === "string") {
      store.remove(id);
      await release(id);
      return { removed: true };
    }
    if (
      typeof action !== "string" ||
      !["test", "create", "update"].includes(action) ||
      typeof provider !== "string" ||
      !isRecord(raw.config) ||
      (action === "update" && typeof id !== "string") ||
      (action === "create" && id !== undefined) ||
      !schemas.has(provider)
    )
      return fail("INVALID_ARGUMENT", "无效的服务商或连接参数。");
    const previous = typeof id === "string" ? store.get(id) : undefined;
    if (previous && provider !== previous.provider)
      return fail("INVALID_ARGUMENT", "请为其他服务商新增连接。");
    const def = providers.get(provider)!;
    const draft = { ...raw.config };
    if (
      previous &&
      def.credentialField &&
      !draft[def.credentialField] &&
      previous.config[def.credentialField]
    ) {
      for (const [key, field] of Object.entries(def.configSchema.properties))
        if (
          field.type === "string" &&
          field.format === "uri" &&
          draft[key] !== previous.config[key]
        )
          fail("INVALID_ARGUMENT", "变更地址时请重新输入密钥。");
      draft[def.credentialField] = previous.config[def.credentialField];
    }
    const config = validateProviderConfig(
      def.configSchema,
      draft as KnowledgeMetadata,
    );
    checkBrowserAddresses(def.configSchema, config);
    const secret = def.credentialField
      ? config[def.credentialField]
      : undefined;
    if (
      secret !== undefined &&
      (typeof secret !== "string" || !/^[!-~]{1,4096}$/.test(secret))
    )
      fail("INVALID_ARGUMENT", "访问令牌格式错误。");
    await def.checkLocalConfig?.(config);
    signal.throwIfAborted();
    if (action === "test") {
      if (def.checkLocalConfig)
        return {
          status: "ready",
          baseCount: await def.countLocalBases?.(config),
        };
      const target = await openProvider(def, config, {
        fetch: options.serviceOptions?.fetch ?? globalThis.fetch,
      });
      try {
        const opts = { signal, timeoutMs: 8000 };
        await target.service.describe(opts);
        const probe = await target.service.probe(opts);
        const firstBase =
          probe.status !== "unavailable"
            ? (await target.bases.list({ limit: 1 }, opts)).items[0]?.name
            : undefined;
        return { status: probe.status, firstBase };
      } finally {
        await target.close();
      }
    }
    if (typeof name !== "string" || !name.trim() || name.length > 120)
      return fail("INVALID_ARGUMENT", "请填写连接名称。");
    const saved = store.save({ name: name.trim(), provider, config }, previous);
    await release(saved.id);
    return describe(saved);
  }
  // Another listener can change or remove a record while this process still owns its SQLite directory.
  let revision = store?.revision;
  const changes = store
    ? setInterval(() => {
        if (!open.size) return;
        try {
          const next = store.revision;
          if (next === revision) return;
          const versions = store.versions();
          revision = next;
          for (const [id, current] of open) {
            if (versions.get(id) !== current.version)
              void release(id).catch(() => {});
          }
        } catch {
          /* A busy configuration database will be checked again on the next tick. */
        }
      }, 1000).unref()
    : undefined;
  async function dispose() {
    clearInterval(changes);
    closed = true;
    try {
      await Promise.allSettled([...open.keys()].map(release));
      await service?.close();
    } finally {
      store?.close();
    }
  }
  try {
    if (configuration)
      service = await createKnowledgeService(
        configuration,
        options.serviceOptions,
      );
    const access = options.access ?? { subjectId: "standalone" };
    const server = await createKnowledgeHttpServer({
      host,
      port: options.port ?? 4317,
      ...(options.allowedHosts ? { allowedHosts: options.allowedHosts } : {}),
      ...(options.allowedOrigins
        ? { allowedOrigins: options.allowedOrigins }
        : {}),
      clientOrigins: [...clientOrigins],
      ...(options.frameOrigins ? { frameOrigins: options.frameOrigins } : {}),
      ...(options.staticDirectory
        ? { staticDirectory: options.staticDirectory }
        : {}),
      ...(service?.transferOrigins
        ? { transferOrigins: service.transferOrigins }
        : {}),
      authorizeManagement: authenticated,
      manageConnections: manage,
      async resolveTransport(req) {
        return authenticated(req)
          ? (await select(req)).createTransport(access)
          : null;
      },
      async resolveAttachments(req) {
        return authenticated(req)
          ? (await select(req)).createAttachmentGateway(access)
          : null;
      },
    });
    let closing: Promise<void> | undefined;
    return {
      service,
      server,
      close() {
        return (closing ??= server.close().finally(dispose));
      },
    };
  } catch (error) {
    await dispose();
    throw error;
  }
}

export {
  loadKnowledgeConfiguration,
  knowledgeEnvironmentCredentials,
} from "./configuration.js";
export {
  createKnowledgeHttpServer,
  createKnowledgeHttpHandler,
  type KnowledgeHttpServer,
  type KnowledgeHttpServerOptions,
} from "./index.js";
