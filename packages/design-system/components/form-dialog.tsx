import { useRef, type ReactNode, type Ref, type RefObject } from "react";
import { cn } from "../lib/utils";
import { Form } from "./form";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "./ui/dialog";

type FormDialogProps = {
  open: boolean;
  title: string;
  description?: ReactNode;
  icon?: ReactNode;
  children: ReactNode;
  onRequestClose: () => void;
  onSubmit: () => void;
  submitLabel?: string;
  pendingLabel?: string;
  cancelLabel?: string;
  pending?: boolean;
  fieldsRef?: Ref<HTMLFieldSetElement>;
  status?: ReactNode;
  submitDisabled?: boolean;
  initialFocusRef?: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  className?: string;
};

/** A controlled dialog. The caller owns validation, persistence and unsaved changes. */
export function FormDialog({
  open,
  title,
  description,
  icon,
  children,
  onRequestClose,
  onSubmit,
  submitLabel = "保存",
  pendingLabel = "保存中",
  cancelLabel = "取消",
  pending = false,
  fieldsRef,
  status,
  submitDisabled = false,
  initialFocusRef,
  returnFocusRef,
  className,
}: FormDialogProps) {
  const origin = useRef<HTMLElement | null>(null);

  function close() {
    if (!pending) onRequestClose();
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent
        className={cn("gap-0 overflow-hidden p-0 sm:max-w-[30rem]", className)}
        showCloseButton={!pending}
        {...(!description && { "aria-describedby": undefined })}
        onOpenAutoFocus={(event) => {
          origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          if (initialFocusRef?.current) {
            event.preventDefault();
            initialFocusRef.current.focus();
          }
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocusRef?.current ?? origin.current;
          if (target?.isConnected) {
            event.preventDefault();
            target.focus({ preventScroll: true });
          }
        }}
        onEscapeKeyDown={(event) => {
          // Radix sees Escape on document capture, before a nested editor or picker can handle it.
          const target = event.target;
          if (
            pending ||
            event.isComposing ||
            (target instanceof HTMLInputElement &&
              (target.closest('[data-slot="inline-edit"]') ||
                target.getAttribute("aria-expanded") === "true" ||
                (target.closest('[data-slot="search-input"]') && target.value && !target.readOnly)))
          )
            event.preventDefault();
        }}
      >
        <Form
          label={title}
          fieldsRef={fieldsRef}
          status={status}
          className="max-h-[calc(100dvh-2rem-var(--mewvis-safe-area-top,0px))]"
          bodyClassName="bg-background"
          submitOnEnter
          onSubmit={onSubmit}
          onCancel={close}
          submitLabel={submitLabel}
          cancelLabel={cancelLabel}
          pending={pending}
          pendingLabel={pendingLabel}
          submitDisabled={submitDisabled}
          header={
            <DialogHeader className="shrink-0 flex-row items-center gap-3 border-b bg-surface-raised p-inset pr-16">
              {icon && (
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-control bg-primary-subtle text-primary [&_svg]:size-icon-lg"
                >
                  {icon}
                </span>
              )}
              <div className="grid min-w-0 gap-1 wrap-anywhere">
                <DialogTitle>{title}</DialogTitle>
                {description && <DialogDescription>{description}</DialogDescription>}
              </div>
            </DialogHeader>
          }
        >
          {children}
        </Form>
      </DialogContent>
    </Dialog>
  );
}
