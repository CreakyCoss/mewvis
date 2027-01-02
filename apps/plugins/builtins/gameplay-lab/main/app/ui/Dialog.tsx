import { useId, useRef, useEffect, type ReactNode } from "react";
import { X } from "lucide-react";
export function Dialog({
  children,
  title,
  close,
  busy = false,
}: {
  children: ReactNode;
  title: string;
  close: () => void;
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    label = useId();
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="gs-dialog"
      aria-labelledby={label}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2 id={label}>{title}</h2>
        <button
          className="gs-icon"
          aria-label="关闭对话框"
          type="button"
          disabled={busy}
          onClick={close}
        >
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
