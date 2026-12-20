import { readResponseJson } from "./internal/http.js";
import { KNOWLEDGE_ERROR_CODES } from "./contracts.js";
import type { KnowledgeConnection, KnowledgeUploadInput } from "./index.js";
import type {
  KnowledgeBase,
  KnowledgeMetadata,
  KnowledgeSearchInput,
  KnowledgeSearchResult,
  KnowledgeJob,
  KnowledgeProbeResult,
  KnowledgeErrorCode,
} from "./contracts.js";
import type {
  KnowledgeProviderConfig,
  KnowledgeProviderDescriptor,
} from "./provider.js";
import { KnowledgeError } from "./errors.js";
import { openHttpConnection } from "./internal/connection.js";
import { parseProviderDescriptor } from "./internal/schema.js";
import { freeze, isRecord } from "./internal/validation.js";

export interface ConnectionInput extends KnowledgeProviderConfig {
  readonly name: string;
}
export interface ConnectionProfile extends ConnectionInput {
  readonly id: string;
  readonly readOnly?: boolean;
  readonly configuredSecrets?: readonly string[];
}
export interface KnowledgeTarget {
  readonly connectionId: string;
  readonly knowledgeBaseId: string;
}
export interface ConnectedBase extends KnowledgeBase {
  readonly connectionId: string;
  readonly connectionName: string;
  readonly provider: string;
}
export interface KnowledgeServiceEndpoint {
  /** 服务根地址或完整的 /api/knowledge 地址。 */
  readonly endpoint: string;
  readonly token?: string;
  readonly fetch?: typeof globalThis.fetch;
  readonly signal?: AbortSignal;
  /** 已连接的服务拒绝当前凭据时通知调用方。供应商认证失败不会触发。 */
  readonly onUnauthenticated?: () => void;
}
export interface KnowledgeWorkspace {
  readonly canManage: boolean;
  /** Whether a web page is served and can be embedded by this caller. */
  readonly web: "none" | "standalone" | "embeddable";
  readonly system: {
    readonly canSelectDirectory: boolean;
    /** 在服务的本机桌面上选择已有目录，用户取消时返回 null。 */
    selectDirectory(options?: { signal?: AbortSignal }): Promise<string | null>;
  };
  readonly providers: {
    list(): Promise<readonly KnowledgeProviderDescriptor[]>;
    get(id: string): Promise<KnowledgeProviderDescriptor>;
  };
  readonly connections: {
    list(): Promise<readonly ConnectionProfile[]>;
    get(id: string): Promise<ConnectionProfile>;
    create(input: ConnectionInput): Promise<ConnectionProfile>;
    update(id: string, input: ConnectionInput): Promise<ConnectionProfile>;
    remove(id: string): Promise<void>;
    test(
      input: KnowledgeProviderConfig,
      id?: string,
    ): Promise<Pick<KnowledgeProbeResult, "status">>;
  };
  /** 按持久化连接 ID 打开完整业务接口。调用者负责 close。 */
  open(id: string): Promise<KnowledgeConnection>;
  readonly bases: {
    list(options?: { connectionId?: string }): Promise<{
      items: ConnectedBase[];
      unavailable: { connectionId: string; code: KnowledgeErrorCode }[];
    }>;
  };
  readonly documents: {
    upload(
      input: KnowledgeUploadInput & { connectionId: string },
    ): Promise<KnowledgeJob>;
  };
  search(
    input: Omit<KnowledgeSearchInput, "knowledgeBaseIds"> & {
      targets: readonly KnowledgeTarget[];
    },
  ): Promise<
    readonly { connectionId: string; result: KnowledgeSearchResult }[]
  >;
  close(): Promise<void>;
}
function invalid(): never {
  throw new KnowledgeError({
    code: "INVALID_RESPONSE",
    message: "知识库服务返回了无效的管理数据。",
  });
}
function profile(value: unknown, expectedId?: string): ConnectionProfile {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    (expectedId !== undefined && value.id !== expectedId) ||
    !/^[a-zA-Z0-9._-]{1,128}$/.test(value.id) ||
    typeof value.name !== "string" ||
    typeof value.provider !== "string" ||
    !isRecord(value.config) ||
    (value.readOnly !== undefined && typeof value.readOnly !== "boolean") ||
    (value.configuredSecrets !== undefined &&
      (!Array.isArray(value.configuredSecrets) ||
        value.configuredSecrets.some((k) => typeof k !== "string")))
  )
    return invalid();
  return freeze(value) as unknown as ConnectionProfile;
}

/** 管理服务与具体知识库连接的生命周期分离。连接信息只由服务端持久化。 */
export async function connectKnowledgeService(
  options: KnowledgeServiceEndpoint,
): Promise<KnowledgeWorkspace> {
  if (
    !isRecord(options) ||
    typeof options.endpoint !== "string" ||
    Object.keys(options).some(
      (k) =>
        !["endpoint", "token", "signal", "fetch", "onUnauthenticated"].includes(
          k,
        ),
    ) ||
    (options.token !== undefined && typeof options.token !== "string") ||
    (options.fetch !== undefined && typeof options.fetch !== "function") ||
    (options.onUnauthenticated !== undefined &&
      typeof options.onUnauthenticated !== "function")
  )
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message: "请先用服务地址连接知识库，再配置供应商。",
    });
  let url: URL;
  try {
    url = new URL(options.endpoint);
  } catch {
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message: "无效的知识库地址。",
    });
  }
  if (url.pathname === "/") url.pathname = "/api/knowledge";
  if (
    url.username ||
    url.password ||
    url.hash ||
    url.search ||
    !["http:", "https:"].includes(url.protocol)
  )
    throw new KnowledgeError({
      code: "INVALID_ARGUMENT",
      message: "无效的知识库地址。",
    });
  const endpoint = url.href.replace(/\/+$/, "");
  const headers: Record<string, string> = options.token
    ? { authorization: "Bearer " + options.token }
    : {};
  const fetcher = options.fetch ?? globalThis.fetch;
  const controller = new AbortController();
  let checkingAuth = false;
  // 业务请求和测试供应商都可能返回 401。只用服务自身的 info 确认登录状态。
  const request: typeof fetch = async (url, init) => {
    const response = await fetcher(url, init);
    const notify = options.onUnauthenticated;
    if (
      response.status === 401 &&
      notify &&
      !checkingAuth &&
      !controller.signal.aborted
    ) {
      checkingAuth = true;
      void manage("info")
        .catch((error) => {
          if (
            !controller.signal.aborted &&
            error instanceof KnowledgeError &&
            error.code === "UNAUTHENTICATED"
          )
            notify();
        })
        .finally(() => {
          checkingAuth = false;
        });
    }
    return response;
  };
  const clients = new Set<KnowledgeConnection>();
  const check = () => {
    if (controller.signal.aborted)
      throw new KnowledgeError({
        code: "UNAVAILABLE",
        message: "连接已关闭。",
      });
  };
  async function manage(
    action: string,
    input: object = {},
    signal?: AbortSignal,
  ): Promise<unknown> {
    check();
    const requestSignal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(60000),
      ...(signal ? [signal] : []),
    ]);
    let response: Response;
    let value: unknown;
    try {
      const send = action === "info" ? fetcher : request;
      response = await send(endpoint + "/connections", {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        credentials: "omit",
        redirect: "error",
        cache: "no-store",
        signal: requestSignal,
        body: JSON.stringify({ ...input, action }),
      });
      value = await readResponseJson(response, 16 * 1024 * 1024, requestSignal);
    } catch (error) {
      if (error instanceof KnowledgeError) throw error;
      throw new KnowledgeError({
        code: requestSignal.aborted
          ? requestSignal.reason?.name === "TimeoutError"
            ? "TIMEOUT"
            : "ABORTED"
          : "TRANSPORT_ERROR",
        message: "知识库连接请求未完成。",
      });
    }
    if (!response.ok) {
      if (
        isRecord(value) &&
        isRecord(value.error) &&
        KNOWLEDGE_ERROR_CODES.includes(
          value.error.code as KnowledgeErrorCode,
        ) &&
        typeof value.error.message === "string"
      )
        throw new KnowledgeError({
          code: value.error.code as KnowledgeErrorCode,
          message: value.error.message,
        });
      throw new KnowledgeError({
        code: response.status === 401 ? "UNAUTHENTICATED" : "TRANSPORT_ERROR",
        message: "无法访问知识库服务。",
      });
    }
    if (value === undefined) return invalid();
    return value;
  }
  const info = await manage("info", {}, options.signal);
  if (
    !isRecord(info) ||
    !Array.isArray(info.providers) ||
    (info.canSelectDirectory !== undefined &&
      typeof info.canSelectDirectory !== "boolean") ||
    (info.web !== undefined &&
      info.web !== "none" &&
      info.web !== "standalone" &&
      info.web !== "embeddable") ||
    typeof info.enabled !== "boolean"
  )
    return invalid();
  const descriptors = Object.freeze(
    info.providers.map((entry) => {
      try {
        return parseProviderDescriptor(entry);
      } catch {
        return invalid();
      }
    }),
  );
  if (new Set(descriptors.map((entry) => entry.id)).size !== descriptors.length)
    invalid();
  const canSelectDirectory = info.enabled && info.canSelectDirectory === true;
  const connections: KnowledgeWorkspace["connections"] = {
    async list() {
      const list = await manage("list");
      return Array.isArray(list)
        ? list.map((item) => profile(item))
        : invalid();
    },
    async get(id) {
      return profile(await manage("get", { id }), id);
    },
    async create({ name, provider, config }) {
      return profile(await manage("create", { name, provider, config }));
    },
    async update(id, { name, provider, config }) {
      return profile(
        await manage("update", { id, name, provider, config }),
        id,
      );
    },
    async remove(id) {
      const result = await manage("remove", { id });
      if (!isRecord(result) || result.removed !== true) invalid();
    },
    async test({ provider, config }, id) {
      const result = await manage("test", { provider, config, id });
      if (
        !isRecord(result) ||
        typeof result.status !== "string" ||
        !["ready", "degraded", "unavailable"].includes(result.status)
      )
        return invalid();
      return { status: result.status as KnowledgeProbeResult["status"] };
    },
  };
  async function open(id: string) {
    check();
    const saved = await connections.get(id);
    check();
    const client = openHttpConnection(
      {
        endpoint,
        fetch: request,
        headers: { ...headers, "x-knowledge-connection": saved.id },
      },
      () => clients.delete(client),
    );
    clients.add(client);
    return client;
  }
  async function using<T>(
    id: string,
    run: (kb: KnowledgeConnection) => Promise<T>,
  ): Promise<T> {
    const client = await open(id);
    try {
      return await run(client);
    } finally {
      await client.close();
    }
  }
  return {
    canManage: info.enabled,
    web: info.web ?? "none",
    system: {
      canSelectDirectory,
      async selectDirectory({ signal } = {}) {
        check();
        if (!canSelectDirectory)
          throw new KnowledgeError({
            code: "NOT_SUPPORTED",
            message: "当前服务不支持选择目录，请手动输入服务端路径。",
          });
        const response = await manage("selectDirectory", {}, signal);
        if (!isRecord(response)) return invalid();
        const path = response.directory;
        if (
          path !== null &&
          (typeof path !== "string" || !path || path.includes("\0"))
        )
          return invalid();
        return path;
      },
    },
    providers: {
      async list() {
        check();
        return descriptors;
      },
      async get(id) {
        check();
        const item = descriptors.find((p) => p.id === id);
        if (!item)
          throw new KnowledgeError({
            code: "NOT_SUPPORTED",
            message: "服务商不可用。",
          });
        return item;
      },
    },
    connections,
    open,
    bases: {
      async list({ connectionId } = {}) {
        const saved =
          connectionId === undefined
            ? await connections.list()
            : [await connections.get(connectionId)];
        const items: ConnectedBase[] = [];
        const unavailable: {
          connectionId: string;
          code: KnowledgeErrorCode;
        }[] = [];
        for (const p of saved) {
          try {
            const bases = await using(p.id, async (kb) => {
              const rows: ConnectedBase[] = [];
              const seen = new Set<string>();
              let cursor: string | null = null;
              do {
                const page = await kb.bases.list(cursor ? { cursor } : {});
                for (const b of page.items)
                  rows.push({
                    ...b,
                    connectionId: p.id,
                    connectionName: p.name,
                    provider: p.provider,
                  });
                cursor = page.nextCursor;
                if (cursor && seen.has(cursor)) invalid();
                if (cursor) seen.add(cursor);
              } while (cursor);
              return rows;
            });
            items.push(...bases);
          } catch (e) {
            if (connectionId !== undefined) throw e;
            unavailable.push({
              connectionId: p.id,
              code: e instanceof KnowledgeError ? e.code : "UNAVAILABLE",
            });
          }
        }
        return { items, unavailable };
      },
    },
    documents: {
      upload: ({ connectionId, ...input }) =>
        using(connectionId, (kb) => kb.documents.upload(input)),
    },
    async search({ targets, ...input }) {
      if (!targets.length)
        throw new KnowledgeError({
          code: "INVALID_ARGUMENT",
          message: "请选择要检索的知识库。",
        });
      const groups = new Map<string, Set<string>>();
      for (const { connectionId, knowledgeBaseId } of targets) {
        const ids = groups.get(connectionId) ?? new Set<string>();
        ids.add(knowledgeBaseId);
        groups.set(connectionId, ids);
      }
      return Promise.all(
        [...groups].map(([connectionId, ids]) =>
          using(connectionId, async (kb) => ({
            connectionId,
            result: await kb.search({ ...input, knowledgeBaseIds: [...ids] }),
          })),
        ),
      );
    },
    async close() {
      controller.abort();
      await Promise.all([...clients].map((c) => c.close()));
    },
  };
}
