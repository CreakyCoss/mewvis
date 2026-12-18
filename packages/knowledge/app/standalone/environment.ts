import {
  createHttpProvider,
  createKnowledgeSDK,
  createKnowledgeConnection,
  KnowledgeError,
  type ConfigurationField,
  type KnowledgeJsonValue,
  type KnowledgeProviderDescriptor,
  type KnowledgeMetadata,
} from "@mewvis/knowledge-sdk";
import type {
  ConnectionProfile,
  KnowledgeAppStorage,
  KnowledgeAppProps,
} from "../connections.js";

const key = "knowledge:profiles";
const primary: ConnectionProfile = {
  id: "primary",
  name: "默认服务",
  provider: "primary",
  config: {},
  readOnly: true,
};

function publicConfig(
  rule: ConfigurationField,
  value: KnowledgeJsonValue,
): KnowledgeJsonValue {
  if (rule.type === "object") {
    const config = value as KnowledgeMetadata;
    const result: Record<string, KnowledgeJsonValue> = {};
    for (const [name, field] of Object.entries(rule.properties)) {
      const child = config[name];
      if (!field.writeOnly && child !== undefined)
        result[name] = publicConfig(field, child);
    }
    return result;
  }
  if (rule.type === "array" && Array.isArray(value)) {
    return rule.items.writeOnly
      ? []
      : value.map((v) => publicConfig(rule.items, v));
  }
  return value;
}

export function browserStorage(
  storage: Storage,
  providers: readonly KnowledgeProviderDescriptor[],
): KnowledgeAppStorage {
  const session = new Map<string, ConnectionProfile>();
  function read(): ConnectionProfile[] {
    const values: ConnectionProfile[] = JSON.parse(
      storage.getItem(key) ?? "[]",
    );
    return values.filter((p) => p.id !== primary.id);
  }
  return {
    async list() {
      return [
        primary,
        ...read()
          .filter((p) => providers.some((d) => d.id === p.provider))
          .map((p) => session.get(p.id) ?? p),
      ];
    },
    async save(profile) {
      const { id, name, provider, config } = profile;
      const descriptor = providers.find((d) => d.id === provider);
      if (!descriptor || id === primary.id)
        throw new Error("不能保存该服务配置。");
      const safe = publicConfig(descriptor.configSchema, config);
      storage.setItem(
        key,
        JSON.stringify([
          ...read().filter((p) => p.id !== id),
          { id, name, provider, config: safe },
        ]),
      );
      session.set(id, profile);
    },
    async remove(id) {
      storage.setItem(key, JSON.stringify(read().filter((p) => p.id !== id)));
      session.delete(id);
    },
  };
}

export async function standalone(
  token: string,
  signal?: AbortSignal,
): Promise<KnowledgeAppProps> {
  const endpoint = new URL("/api/knowledge", location.origin).href;
  const headers: Record<string, string> = token
    ? { authorization: "Bearer " + token }
    : {};
  async function manage<T>(params: Record<string, unknown>): Promise<T> {
    const response = await fetch(endpoint + "/connections", {
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      redirect: "error",
      body: JSON.stringify(params),
      ...(params.action === "info" && signal ? { signal } : {}),
    });
    const info = await response.json();
    if (!response.ok) {
      if (response.status === 401)
        throw new KnowledgeError({
          code: "UNAUTHENTICATED",
          message: "认证失败，请检查服务令牌。",
        });
      throw new Error(
        info.error?.code === "INVALID_ARGUMENT"
          ? info.error.message
          : "无法连接，请检查服务地址、访问权限和协议版本。",
      );
    }
    return info;
  }
  const { enabled, providers } = await manage<{
    enabled: boolean;
    providers: KnowledgeProviderDescriptor[];
  }>({ action: "info" });
  const sdk = createKnowledgeSDK(
    providers.map((d) => ({
      ...d,
      async connect(config: KnowledgeMetadata) {
        const { id } = await manage<{ id: string }>({
          action: "connect",
          provider: d.id,
          config,
        });
        return {
          ...createHttpProvider({
            endpoint,
            headers: { ...headers, "x-knowledge-connection": id },
          }),
          async close() {
            await manage({ action: "close", id });
          },
        };
      },
    })),
  );
  return {
    sdk,
    manageConnections: enabled,
    preferences: localStorage,
    storage: enabled
      ? browserStorage(localStorage, providers)
      : {
          async list() {
            return [primary];
          },
          async save() {
            throw new Error("当前服务未启用连接管理。");
          },
          async remove() {
            throw new Error("当前服务未启用连接管理。");
          },
        },
    async acquire(profile) {
      const timeout = { timeoutMs: 60000 };
      const client =
        profile.id === primary.id
          ? createKnowledgeConnection(
              createHttpProvider({ endpoint, headers }),
              timeout,
            )
          : await sdk.connect(
              { provider: profile.provider, config: profile.config },
              timeout,
            );
      return { client, release: () => client.close() };
    },
  };
}
