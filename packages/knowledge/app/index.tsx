import "./styles/workspace.css";
import "./styles/components.css";
import { App } from "./App.js";
import { useConnections } from "./connections.js";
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
  /** 只管理连接记录。文档、任务和原件均从连接获取。 */
  readonly storage: KnowledgeAppStorage;
  /** 省略时使用 SDK 内置的标准 HTTP 连接。 */
  readonly sdk?: KnowledgeSDK;
  /** 省略时打开存储返回的首条记录。 */
  readonly initialConnectionId?: string;
  /** 可复用宿主连接。省略时由页面负责创建并关闭连接。 */
  readonly acquire?: (profile: ConnectionProfile) => Promise<ConnectionLease>;
  readonly onUnauthenticated?: () => void;
  readonly manageConnections?: boolean;
  readonly preferences?: Pick<Storage, "getItem" | "setItem">;
}

/** 宿主接入入口。连接的创建、切换和释放由 useConnections 管理。 */
export function KnowledgeApp(props: KnowledgeAppProps) {
  const connections = useConnections(props);
  const { active, settings, error, retry } = connections;
  return (
    <>
      {!active && (
        <main className="knowledge-ui knowledge-connect">
          {error ? (
            <>
              <p role="alert">{error}</p>
              <button onClick={retry}>重试</button>
            </>
          ) : settings ? null : (
            <p>正在连接知识库…</p>
          )}
        </main>
      )}
      <App connections={connections} />
    </>
  );
}
