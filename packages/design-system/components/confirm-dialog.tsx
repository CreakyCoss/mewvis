import { useRef, type ReactNode, type RefObject } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./ui/alert-dialog";
import { Button } from "./ui/button";

type ConfirmDialogProps = {
  open: boolean;
  title: string;
  description: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
  returnFocusRef?: RefObject<HTMLElement | null>;
};

/** AlertDialog focuses Cancel first. Only the caller closes a confirmed action. */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "取消",
  destructive = false,
  pending = false,
  onCancel,
  onConfirm,
  returnFocusRef,
}: ConfirmDialogProps) {
  const origin = useRef<HTMLElement | null>(null);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !pending) onCancel();
      }}
    >
      <AlertDialogContent
        className="gap-inset rounded-panel p-inset data-[size=default]:max-w-[25rem] data-[size=default]:sm:max-w-[25rem]"
        onOpenAutoFocus={() => {
          origin.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        }}
        onCloseAutoFocus={(event) => {
          const target = returnFocusRef?.current ?? origin.current;
          event.preventDefault();
          if (
            target?.isConnected &&
            target.getClientRects().length &&
            (document.activeElement === document.body ||
              (event.currentTarget instanceof HTMLElement && event.currentTarget.contains(document.activeElement)))
          ) {
            target.focus({ preventScroll: true });
          }
        }}
        onEscapeKeyDown={(event) => {
          if (pending || event.isComposing) event.preventDefault();
        }}
      >
        <AlertDialogHeader className="place-items-start gap-2 text-left wrap-anywhere">
          <AlertDialogTitle className="text-body">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-label">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row flex-wrap justify-end">
          <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            loading={pending}
            loadingText="处理中"
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
