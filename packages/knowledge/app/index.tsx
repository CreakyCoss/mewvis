import "./styles/surface.css";
import "./styles/workspace.css";
import "./styles/components.css";
import "./styles/original.css";
import "./styles/manager.css";
import "./styles/welcome.css";
import "./styles/search.css";
import { Button } from "design-system/components/ui/button";
import { KnowledgeSurface } from "./components/layers.js";
import { App } from "./App.js";
import { useProviderConnections } from "./hooks/use-provider-connections.js";
import type { KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
export { KnowledgeDocumentView } from "./components/reader.js";
export { evidenceRange } from "./components/helpers.js";
export { KnowledgeSample } from "./components/sample.js";
export { KnowledgeWelcome } from "./components/welcome.js";
export type { ConnectionProfile } from "@mewvis/knowledge-sdk";

export interface KnowledgeAppProps {
  /** 调用方负责关闭服务连接。页面只释放自己打开的业务客户端。 */
  readonly knowledge: KnowledgeWorkspace;
}

/** 共享页面入口。调用方持有服务连接，页面管理供应商连接。 */
export function KnowledgeApp({ knowledge }: KnowledgeAppProps) {
  const connections = useProviderConnections(knowledge);
  const { active, settings, error, retry } = connections;
  const app = <App connections={connections} />;
  return (
    <KnowledgeSurface>
      {active ? (
        app
      ) : (
        <section className="knowledge-ui knowledge-setup">
          {settings ? (
            app
          ) : error ? (
            <div className="knowledge-setup-message">
              <p role="alert">{error}</p>
              <Button variant="outline" onClick={retry}>
                重试
              </Button>
            </div>
          ) : (
            <p role="status">正在连接知识库…</p>
          )}
        </section>
      )}
    </KnowledgeSurface>
  );
}
