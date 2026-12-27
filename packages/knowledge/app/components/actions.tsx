import { useState } from "react";
import { X, CircleCheck } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { KnowledgeDialog } from "./layers.js";
import { KnowledgeBaseDialog, KnowledgeImportDialog } from "./dialogs.js";
import { OriginalViewer } from "./original-viewer.js";
import type { KnowledgeWorkspace } from "../pages/workspace.js";
import { errorText } from "./helpers.js";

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
  return (
    <>
      {w.dialog?.kind === "edit-base" && (
        <KnowledgeBaseDialog
          base={w.dialog.base}
          pending={w.busy}
          locations={[
            { id: w.connectionId, label: w.serviceLabel, canImport: false },
          ]}
          onClose={() => w.setDialog(undefined)}
          onSubmit={(input) =>
            w.run(async () => {
              if (w.dialog?.kind !== "edit-base") return;
              await w.client.bases.update(
                { knowledgeBaseId: w.dialog.base.id, patch: input },
                w.mutationOptions(w.dialog.base),
              );
              w.setNotice({
                tone: "success",
                text: `已保存「${input.name}」的修改`,
              });
              w.refreshBases();
              w.setDialog(undefined);
            })
          }
        />
      )}
      {w.dialog?.kind === "import" && w.base && !w.managing && (
        <KnowledgeImportDialog
          key={w.base.id}
          connectionName={w.serviceLabel}
          created={!!w.dialog.created}
          files={w.dialog.files}
          text={w.dialog.text}
          base={w.base}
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
      {w.original && (
        <OriginalViewer file={w.original} onClose={w.closeOriginal} />
      )}
    </>
  );
}
