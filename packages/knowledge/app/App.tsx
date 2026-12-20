import { lazy, Suspense, useState } from "react";
import { Plus, X, CircleCheck, AlertCircle } from "lucide-react";
import { KnowledgeManagerPage } from "./pages/manager.js";
import { WorkspaceToolbar } from "./components/toolbar.js";
import { Button } from "design-system/components/ui/button";
import { KnowledgeDialog } from "./components/layers.js";
import { Connections } from "./components/connections.js";
import type { useProviderConnections } from "./hooks/use-provider-connections.js";
import type { WorkspaceProps } from "./pages/types.js";
import {
  KnowledgeBaseDialog,
  KnowledgeImportDialog,
} from "./components/dialogs.js";
import { KnowledgeWorkbench, KnowledgeEmpty } from "./pages/pages.js";
import {
  useKnowledgeWorkspace,
  type KnowledgeWorkspace,
} from "./pages/workspace.js";
import { errorText } from "./components/helpers.js";

const OriginalViewer = lazy(() =>
  import("./components/original-viewer.js").then((m) => ({
    default: m.OriginalViewer,
  })),
);

/** 连接切换时只重建工作台，清空上一个服务的文档、任务和检索状态。 */
export function App({
  connections,
}: {
  connections: ReturnType<typeof useProviderConnections>;
}) {
  const { active, manageConnections, showSettings } = connections;
  return (
    <>
      {active && (
        <Workspace
          key={active.revision}
          connections={connections}
          client={active.client}
          serviceLabel={active.name}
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

function Confirmation({ workspace: w }: { workspace: KnowledgeWorkspace }) {
  const [error, setError] = useState("");
  const dialog = w.dialog;
  if (dialog?.kind !== "confirm") return null;
  return (
    <KnowledgeDialog
      className="knowledge-confirm-dialog"
      title={dialog.title}
      description={dialog.description}
      busy={w.busy}
      onClose={() => w.setDialog(undefined)}
    >
      {error && (
        <p className="knowledge-error" role="alert">
          {error}
        </p>
      )}
      <div className="knowledge-dialog-actions">
        <Button
          variant="outline"
          onClick={() => w.setDialog(undefined)}
          disabled={w.busy}
        >
          取消
        </Button>
        <Button
          variant={dialog.destructive ? "destructive" : "default"}
          disabled={w.busy}
          onClick={() => {
            void w
              .run(dialog.action)
              .catch((reason) => setError(errorText(reason)));
          }}
        >
          {w.busy ? "提交中…" : dialog.title}
        </Button>
      </div>
    </KnowledgeDialog>
  );
}

function Workspace(
  props: WorkspaceProps & {
    connections: ReturnType<typeof useProviderConnections>;
  },
) {
  const w = useKnowledgeWorkspace(props);
  const { managing } = w;
  const probe = w.connection.data?.probe;
  const status =
    probe?.status === "ready"
      ? "服务可用"
      : probe?.status === "degraded"
        ? "部分能力可用"
        : "服务不可用";
  return (
    <div className="knowledge-ui knowledge-app">
      <main className="knowledge-main">
        <WorkspaceToolbar workspace={w} connections={props.connections} />
        {w.notice && (
          <div
            className={`knowledge-notice is-${w.notice.tone}`}
            role={w.notice.tone === "error" ? "alert" : "status"}
          >
            {w.notice.tone === "success" && (
              <CircleCheck size={16} className="knowledge-success" />
            )}
            <span>{w.notice.text}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="关闭提示"
              onClick={() => w.setNotice(undefined)}
            >
              <X size={16} />
            </Button>
          </div>
        )}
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
          <KnowledgeWorkbench key={w.baseId} workspace={w} />
        ) : managing ? null : (
          <KnowledgeEmpty
            title={
              w.bases.pending || w.basePending
                ? "正在读取知识库…"
                : w.globalCan("bases.create")
                  ? "从一个知识库开始"
                  : "暂无可访问的知识库"
            }
            action={
              !w.bases.pending &&
              !w.basePending &&
              w.globalCan("bases.create") ? (
                <Button onClick={() => w.setDialog({ kind: "create-base" })}>
                  <Plus />
                  新建知识库
                </Button>
              ) : undefined
            }
          >
            {w.globalCan("bases.create")
              ? "创建知识库，导入资料，再用一个问题验证检索。"
              : "请检查当前连接和知识库访问权限。"}
          </KnowledgeEmpty>
        )}
        {managing && w.connection.data && (
          <KnowledgeManagerPage workspace={w} />
        )}
      </main>
      {(w.dialog?.kind === "create-base" || w.dialog?.kind === "edit-base") && (
        <KnowledgeBaseDialog
          key={w.dialog.kind === "edit-base" ? w.dialog.base.id : "create"}
          {...(w.dialog.kind === "edit-base" ? { base: w.dialog.base } : {})}
          pending={w.busy}
          onClose={() => w.setDialog(undefined)}
          onSubmit={async (input) =>
            w.run(async () => {
              if (w.dialog?.kind === "edit-base") {
                await w.client.bases.update(
                  { knowledgeBaseId: w.dialog.base.id, patch: input },
                  w.mutationOptions(w.dialog.base),
                );
                w.setNotice({
                  tone: "success",
                  text: `已保存「${input.name}」的修改`,
                });
              } else {
                const base = await w.client.bases.create(
                  input,
                  w.mutationOptions(),
                );
                if (managing)
                  w.setNotice({
                    tone: "success",
                    text: `已创建「${base.name}」`,
                  });
                else w.selectBase(base.id);
              }
              w.refreshBases();
              w.setDialog(undefined);
            })
          }
        />
      )}
      {w.dialog?.kind === "import" && (
        <KnowledgeImportDialog
          base={w.dialog.base}
          client={w.client}
          onSubmitFiles={w.importFiles}
          {...(w.dialog.replace ? { replacement: w.dialog.replace } : {})}
          pending={w.busy}
          idempotency={w.description?.capabilities.idempotency ?? false}
          onClose={() => w.setDialog(undefined)}
          onSubmit={w.importDocuments}
        />
      )}
      {w.dialog?.kind === "confirm" && <Confirmation workspace={w} />}
      {w.dialog?.kind === "status" && (
        <KnowledgeDialog
          className="knowledge-status-dialog"
          title="连接状态"
          description={
            <>
              {props.serviceLabel ?? "知识库服务"} · {status}
            </>
          }
          onClose={() => w.setDialog(undefined)}
        >
          <div className="knowledge-checks">
            {probe?.checks.map((check, index) => (
              <div key={index}>
                {check.status === "ok" ? (
                  <CircleCheck className="knowledge-success" size={18} />
                ) : (
                  <AlertCircle className="knowledge-warning" size={18} />
                )}
                <span>{check.message ?? check.name}</span>
              </div>
            ))}
          </div>
          <div className="knowledge-dialog-actions">
            {props.onConnectionSettings && (
              <Button
                variant="outline"
                onClick={() => {
                  w.setDialog(undefined);
                  props.onConnectionSettings?.();
                }}
              >
                连接设置
              </Button>
            )}
            <Button onClick={w.recheck} disabled={w.connection.pending}>
              重新检查
            </Button>
          </div>
        </KnowledgeDialog>
      )}
      {w.original && (
        <Suspense fallback={null}>
          <OriginalViewer file={w.original} onClose={w.closeOriginal} />
        </Suspense>
      )}
    </div>
  );
}
