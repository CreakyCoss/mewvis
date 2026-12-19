import "./styles/workspace.css";
import "./styles/components.css";
import { App } from "./App.js";
import { useConnections } from "./connections.js";
import type { KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
export type { ConnectionProfile } from "@mewvis/knowledge-sdk";

export interface KnowledgeAppProps {
  /** 调用方负责关闭服务连接。页面只释放自己打开的业务客户端。 */
  readonly knowledge: KnowledgeWorkspace;
  readonly initialConnectionId?: string;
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
