import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
export function Sheet({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    label = useId();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      className={"gs-sheet" + (wide ? " gs-sheet-wide" : "")}
      ref={ref}
      aria-labelledby={label}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        close();
      }}
    >
      <header>
        <h2 id={label}>{title}</h2>
        <button className="gs-icon" aria-label="关闭面板" onClick={close}>
          <X />
        </button>
      </header>
      {children}
    </dialog>
  );
}
