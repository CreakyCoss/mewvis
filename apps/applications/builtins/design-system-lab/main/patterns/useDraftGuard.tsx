import { useLayoutEffect, useState, type RefObject } from "react";
import { ConfirmDialog } from "design-system/components/confirm-dialog";

export type LeaveGuard = RefObject<((action: () => void) => void) | null>;

export function useDraftGuard(dirty: boolean, pending: boolean, reset: () => void, guard?: LeaveGuard) {
  const [leave, setLeave] = useState<(() => void) | null>(null);

  function requestLeave(action: () => void) {
    if (pending) return;
    if (dirty) setLeave(() => action);
    else action();
  }

  useLayoutEffect(() => {
    if (!guard) return;
    guard.current = requestLeave;
    return () => {
      guard.current = null;
    };
  });

  return {
    requestLeave,
    discard: (
      <ConfirmDialog
        open={!!leave}
        title="放弃未保存的修改？"
        description="放弃后，本次输入的内容将丢失。"
        cancelLabel="继续编辑"
        confirmLabel="放弃修改"
        destructive
        onCancel={() => setLeave(null)}
        onConfirm={() => {
          setLeave(null);
          reset();
          leave?.();
        }}
      />
    ),
  };
}
