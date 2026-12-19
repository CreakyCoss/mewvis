import { useCallback, useEffect, useRef, useState } from "react";
import {
  KnowledgeError,
  type KnowledgeWorkspace,
  type KnowledgeProviderDescriptor,
  type ConnectionProfile,
} from "@mewvis/knowledge-sdk";
import type { KnowledgeAppProps } from "./index.js";
import { errorText } from "./components/helpers.js";

export function connectionError(reason: unknown) {
  if (reason instanceof KnowledgeError && reason.code === "UNAUTHENTICATED")
    return "服务商认证失败，请检查连接中的访问令牌或密钥。";
  return reason instanceof KnowledgeError && reason.code === "CONFLICT"
    ? "连接冲突。若另一服务正在使用同一数据目录，请先关闭该服务或选择其他目录。"
    : errorText(reason);
}

export async function openProfile(
  knowledge: KnowledgeWorkspace,
  profile: ConnectionProfile,
) {
  const client = await knowledge.open(profile.id);
  try {
    await client.service.describe();
    return {
      client,
      id: profile.id,
      name: profile.name,
      release: () => client.close(),
    };
  } catch (error) {
    await client.close();
    throw error;
  }
}

type Active = Awaited<ReturnType<typeof openProfile>>;

/** 切换成功后才释放旧连接。异步请求过期或保存失败时只释放新连接。 */
export function useConnections({
  knowledge,
  initialConnectionId,
  onUnauthenticated,
  manageConnections: allowManagement = true,
  preferences,
}: KnowledgeAppProps) {
  const manageConnections = allowManagement && knowledge.canManage;
  const [providers, setProviders] = useState<
    readonly KnowledgeProviderDescriptor[]
  >([]);
  const [active, setActive] = useState<Active & { revision: number }>();
  const [profiles, setProfiles] = useState<readonly ConnectionProfile[]>([]);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const current = useRef<Active | undefined>(undefined);
  const revision = useRef(0);
  const select = useCallback(
    async (profile: ConnectionProfile, saved = false) => {
      const request = ++revision.current;
      if (saved) {
        if (current.current?.id === profile.id) {
          void current.current.release().catch(() => {});
          current.current = undefined;
          setActive(undefined);
        }
        const list = await knowledge.connections.list();
        if (request !== revision.current) return;
        setProfiles(list);
      }
      let next: Active;
      try {
        next = await openProfile(knowledge, profile);
      } catch (e) {
        if (saved)
          throw new Error("连接已保存，打开失败。" + connectionError(e));
        throw e;
      }
      try {
        if (request !== revision.current) return;
        const previous = current.current;
        current.current = next;
        setActive({ ...next, revision: request });
        setError("");
        setSettings(false);
        void previous?.release().catch(() => {});
      } finally {
        if (current.current !== next) await next.release();
      }
    },
    [knowledge],
  );
  useEffect(() => {
    let disposed = false;
    let listed = false;
    setActive(undefined);
    setProfiles([]);
    setSettings(false);
    setError("");
    async function initialize() {
      const [list, definitions] = await Promise.all([
        knowledge.connections.list(),
        knowledge.providers.list(),
      ]);
      if (disposed) return;
      listed = true;
      setProfiles(list);
      setProviders(definitions);
      const initial =
        initialConnectionId === undefined
          ? list[0]
          : list.find((p) => p.id === initialConnectionId);
      if (initial) await select(initial);
      else if (manageConnections) setSettings(true);
      else setError("没有可用的服务连接。");
    }
    void initialize().catch((reason) => {
      if (disposed) return;
      if (
        !listed &&
        onUnauthenticated &&
        reason instanceof KnowledgeError &&
        reason.code === "UNAUTHENTICATED"
      )
        onUnauthenticated();
      else {
        setError(connectionError(reason));
        setSettings(listed && manageConnections);
      }
    });
    return () => {
      disposed = true;
      revision.current++;
      void current.current?.release().catch(() => {});
      current.current = undefined;
    };
  }, [
    knowledge,
    initialConnectionId,
    select,
    manageConnections,
    onUnauthenticated,
    retry,
  ]);
  const showSettings = useCallback(() => {
    setError("");
    setSettings(true);
    const request = revision.current;
    void knowledge.connections
      .list()
      .then((list) => {
        if (request === revision.current) setProfiles(list);
      })
      .catch((reason) => {
        if (
          request === revision.current &&
          reason instanceof KnowledgeError &&
          reason.code === "UNAUTHENTICATED"
        )
          onUnauthenticated?.();
      });
  }, [knowledge, onUnauthenticated]);
  return {
    knowledge,
    providers,
    manageConnections,
    preferences,
    onUnauthenticated: manageConnections
      ? showSettings
      : (onUnauthenticated ?? showSettings),
    active,
    profiles,
    settings,
    error,
    select,
    showSettings,
    retry: () => setRetry((n) => n + 1),
    closeSettings: () => setSettings(false),
    async remove(id: string) {
      revision.current++;
      await knowledge.connections.remove(id);
      if (current.current?.id === id) {
        await current.current.release();
        current.current = undefined;
        setActive(undefined);
      }
      setProfiles(await knowledge.connections.list());
    },
  };
}
