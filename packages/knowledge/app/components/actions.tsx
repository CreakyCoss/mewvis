import { lazy, Suspense, useState } from "react";
import { X, CircleCheck, AlertCircle } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { KnowledgeDialog } from "./layers.js";
import { KnowledgeBaseDialog, KnowledgeImportDialog } from "./dialogs.js";
import type { KnowledgeWorkspace } from "../pages/workspace.js";
import { errorText } from "./helpers.js";

const OriginalViewer = lazy(() =>
  import("./original-viewer.js").then((m) => ({
    default: m.OriginalViewer,
  })),
);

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

export function Notice({ workspace: w }: { workspace: KnowledgeWorkspace }) {
  return (
    <>
      {" "}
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
    </>
  );
}

export function WorkspaceDialogs({
  workspace: w,
}: {
  workspace: KnowledgeWorkspace;
}) {
  const probe = w.connection.data?.probe;
  const status =
    probe?.status === "ready"
      ? "服务可用"
      : probe?.status === "degraded"
        ? "部分能力可用"
        : "服务不可用";
  return (
    <>
      {(w.dialog?.kind === "create-base" || w.dialog?.kind === "edit-base") && (
        <KnowledgeBaseDialog
          connectionName={w.serviceLabel}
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
                if (w.managing || w.catalogOnly)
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
          files={w.dialog.files}
          text={w.dialog.text}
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
              {w.serviceLabel ?? "知识库服务"} · {status}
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
    </>
  );
}
