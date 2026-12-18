import { useCallback, useEffect, useRef, useState } from "react";
import {
  Knowledge,
  KnowledgeError,
  type KnowledgeSDK,
} from "@mewvis/knowledge-sdk";
import type {
  ConnectionLease,
  ConnectionProfile,
  KnowledgeAppProps,
} from "./index.js";
import { errorText } from "./components/helpers.js";

export async function openProfile(
  sdk: KnowledgeSDK,
  profile: ConnectionProfile,
  acquire?: KnowledgeAppProps["acquire"],
) {
  const lease = acquire ? await acquire(profile) : await connect();
  async function connect(): Promise<ConnectionLease> {
    const client = await sdk.connect(
      { provider: profile.provider, config: profile.config },
      { timeoutMs: 60000 },
    );
    return { client, release: () => client.close() };
  }
  let released = false;
  async function release() {
    if (released) return;
    released = true;
    await lease.release?.();
  }
  try {
    await lease.client.service.describe();
    return {
      client: lease.client,
      id: profile.id,
      name: profile.name,
      release,
    };
  } catch (error) {
    await release();
    throw error;
  }
}

type Active = Awaited<ReturnType<typeof openProfile>>;

/** 切换成功后才释放旧连接。异步请求过期或保存失败时只释放新连接。 */
export function useConnections({
  storage,
  sdk = Knowledge,
  initialConnectionId,
  acquire,
  onUnauthenticated,
  manageConnections = true,
  preferences,
}: KnowledgeAppProps) {
  const [active, setActive] = useState<Active & { revision: number }>();
  const [profiles, setProfiles] = useState<readonly ConnectionProfile[]>([]);
  const [settings, setSettings] = useState(false);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const current = useRef<Active | undefined>(undefined);
  const revision = useRef(0);
  const select = useCallback(
    async (profile: ConnectionProfile, save = false) => {
      const request = ++revision.current;
      const next = await openProfile(sdk, profile, acquire);
      try {
        if (request !== revision.current) return;
        if (save) {
          await storage.save(profile);
          const list = await storage.list();
          if (request !== revision.current) return;
          setProfiles(list);
        }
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
    [storage, sdk, acquire],
  );
  useEffect(() => {
    let disposed = false;
    setActive(undefined);
    setProfiles([]);
    setSettings(false);
    setError("");
    async function initialize() {
      const list = await storage.list();
      if (disposed) return;
      setProfiles(list);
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
        onUnauthenticated &&
        reason instanceof KnowledgeError &&
        reason.code === "UNAUTHENTICATED"
      )
        onUnauthenticated();
      else {
        setError(errorText(reason));
        setSettings(manageConnections);
      }
    });
    return () => {
      disposed = true;
      revision.current++;
      void current.current?.release().catch(() => {});
      current.current = undefined;
    };
  }, [
    storage,
    initialConnectionId,
    select,
    manageConnections,
    onUnauthenticated,
    retry,
  ]);
  const showSettings = useCallback(() => setSettings(true), []);
  return {
    sdk,
    manageConnections,
    preferences,
    onUnauthenticated: onUnauthenticated ?? showSettings,
    active,
    profiles,
    settings,
    error,
    select,
    showSettings,
    retry: () => setRetry((n) => n + 1),
    closeSettings: () => setSettings(false),
    async remove(id: string) {
      await storage.remove(id);
      setProfiles(await storage.list());
    },
  };
}
