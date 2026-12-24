import { CheckCircle2 } from "lucide-react";
import { KnowledgeWelcome } from "./components/welcome.js";
import { KnowledgeBaseDialog } from "./components/dialogs.js";
import { WorkspaceDialogs, Notice } from "./components/actions.js";
import { KnowledgeManagerPage } from "./pages/manager.js";

import { Button } from "design-system/components/ui/button";

import { Connections } from "./components/connections.js";
import type { useProviderConnections } from "./hooks/use-provider-connections.js";
import type { WorkspaceProps } from "./pages/types.js";
import { KnowledgeWorkbench, KnowledgeEmpty } from "./pages/pages.js";
import { useKnowledgeWorkspace } from "./pages/workspace.js";
import { FirstLibrary } from "./components/first-library.js";
import { importModes } from "./components/capabilities.js";
import {
  errorText,
  directoryKey,
  profileDirectory,
} from "./components/helpers.js";

/** 连接切换时只重建工作台，清空上一个服务的文档、任务和检索状态。 */
export function App({
  connections,
}: {
  connections: ReturnType<typeof useProviderConnections>;
}) {
  const { active, manageConnections, showSettings } = connections;
  if (
    !active &&
    connections.settings &&
    manageConnections &&
    !connections.profiles.length
  ) {
    const local = connections.providers.find((d) => {
      const key = directoryKey(d);
      return key && d.configSchema.required?.every((name) => name === key);
    });
    if (local)
      return <FirstLibrary connections={connections} provider={local} />;
  }
  return (
    <>
      {active && (
        <Workspace
          key={active.revision}
          connections={connections}
          client={active.client}
          initialBaseId={active.initialBaseId}
          discover={active.discover}
          importOnOpen={active.importOnOpen}
          connectionId={active.id}
          serviceLabel={
            connections.profiles.find((p) => p.id === active.id)?.name ??
            active.name
          }
          {...(manageConnections ? { onConnectionSettings: showSettings } : {})}
        />
      )}
      {connections.settings && manageConnections && (
        <Connections
          initialError={connections.error}
          knowledge={connections.knowledge}
          providers={connections.providers}
          profiles={connections.profiles}
          activeId={active?.id}
          onSelect={connections.select}
          onClose={connections.closeSettings}
          onRemove={connections.remove}
        />
      )}
    </>
  );
}

function Workspace(
  props: WorkspaceProps & {
    connections: ReturnType<typeof useProviderConnections>;
  },
) {
  const w = useKnowledgeWorkspace(props);
  const { managing } = w;
  const current = props.connections.profiles.find(
    (p) => p.id === props.connectionId,
  );
  const provider = props.connections.providers.find(
    (d) => d.id === current?.provider,
  );
  const location = profileDirectory(current, provider);
  const subtitle = Array.from(
    new Set(
      [
        props.serviceLabel,
        directoryKey(provider)
          ? "本地存储"
          : (provider?.name ?? current?.provider),
      ].filter(Boolean),
    ),
  ).join(" · ");
  return (
    <div className="knowledge-ui knowledge-app">
      <main className="knowledge-main">
        {!managing && <Notice workspace={w} />}
        {w.connection.pending ? (
          <KnowledgeEmpty title="正在连接知识库…" />
        ) : w.connection.error ? (
          <KnowledgeEmpty
            title="暂时无法连接服务"
            action={
              <div className="knowledge-dialog-actions">
                <Button variant="outline" onClick={w.recheck}>
                  重试
                </Button>
                {props.onConnectionSettings && (
                  <Button
                    onClick={() => {
                      w.setDialog(undefined);
                      props.onConnectionSettings?.();
                    }}
                  >
                    连接设置
                  </Button>
                )}
              </div>
            }
          >
            {errorText(w.connection.error)}
          </KnowledgeEmpty>
        ) : w.base ? (
          <KnowledgeWorkbench
            key={w.baseId}
            workspace={w}
            subtitle={subtitle}
          />
        ) : w.bases.pending ||
          w.basePending ||
          (w.bases.items.length > 0 && !w.baseError) ? (
          <KnowledgeEmpty title="正在读取知识库…" />
        ) : !w.bases.error && !w.baseError && w.globalCan("bases.create") ? (
          <KnowledgeWelcome
            stage="book"
            title="创建第一个知识库"
            subtitle="连接已就绪，给知识库起个名字就可以导入文档。"
          >
            <div className="knowledge-base-dialog box">
              <div className="knowledge-connected">
                <CheckCircle2 size={17} />
                <strong>{subtitle}</strong>
                {typeof location === "string" && (
                  <span title={location}>{location}</span>
                )}
              </div>
              <KnowledgeBaseDialog
                inline
                canImport={importModes(w.description?.capabilities).available}
                pending={w.busy}
                onClose={w.manageBases}
                onSubmit={(input, importAfter) =>
                  w.run(async () => {
                    const base = await w.client.bases.create(
                      input,
                      w.mutationOptions(),
                    );
                    w.selectBase(base.id);
                    w.refreshBases();
                    if (importAfter && w.canImport(base))
                      w.setDialog({ kind: "import", base, created: true });
                  })
                }
              />
            </div>
          </KnowledgeWelcome>
        ) : (
          <KnowledgeEmpty
            title="暂无可访问的知识库"
            action={
              <Button variant="outline" onClick={w.manageBases}>
                管理知识库
              </Button>
            }
          >
            请检查当前连接和知识库访问权限。
          </KnowledgeEmpty>
        )}
        {managing && (
          <KnowledgeManagerPage workspace={w} connections={props.connections} />
        )}
      </main>
      <WorkspaceDialogs workspace={w} />
    </div>
  );
}
