import type {
  KnowledgeConnection,
  KnowledgeConnectionOptions,
  KnowledgeSDK,
} from "@mewvis/knowledge-sdk";

export interface ConnectionProfile extends KnowledgeConnectionOptions {
  readonly id: string;
  readonly name: string;
  readonly readOnly?: boolean;
}

export interface KnowledgeAppStorage {
  list(): Promise<readonly ConnectionProfile[]>;
  save(profile: ConnectionProfile): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface ConnectionLease {
  readonly client: KnowledgeConnection;
  /** 宿主借出的连接只执行 release，未指定时由宿主全权管理。 */
  release?(): void | Promise<void>;
}

export interface KnowledgeAppProps {
  readonly storage: KnowledgeAppStorage;
  readonly sdk?: KnowledgeSDK;
  readonly initialConnectionId?: string;
  readonly acquire?: (profile: ConnectionProfile) => Promise<ConnectionLease>;
  readonly onUnauthenticated?: () => void;
  readonly manageConnections?: boolean;
  readonly preferences?: Pick<Storage, "getItem" | "setItem">;
}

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
