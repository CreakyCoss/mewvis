import type { ReactNode } from "react";
import { AlertCircle, Code2, FileCode2, LoaderCircle, X } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "design-system/components/ui/dialog";

export function Empty({
  title,
  children,
  action,
  icon,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className="wk-empty">
      {icon ?? <Code2 className="wk-empty-icon" />}
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}
export function ErrorNotice({ children }: { children: ReactNode }) {
  return (
    <div className="wk-error" role="alert">
      <AlertCircle />
      <span>{children}</span>
    </div>
  );
}
export function Busy({ text = "正在加载…" }: { text?: string }) {
  return (
    <div className="wk-loading" role="status">
      <LoaderCircle className="wk-spin" />
      {text}
    </div>
  );
}
export function Modal({
  title,
  children,
  onClose,
  busy = false,
  className = "",
}: {
  title: string;
  children: ReactNode;
  onClose(): void;
  busy?: boolean;
  className?: string;
}) {
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className={`wk-modal ${className}`} showCloseButton={false} aria-describedby={undefined}>
        <div className="wk-modal-content">
          <header>
            <DialogTitle>{title}</DialogTitle>
            <button type="button" className="wk-icon-button" onClick={onClose} disabled={busy} aria-label="关闭">
              <X />
            </button>
          </header>
          {children}
        </div>
      </DialogContent>
    </Dialog>
  );
}
export function FileIcon() {
  return <FileCode2 aria-hidden="true" />;
}
