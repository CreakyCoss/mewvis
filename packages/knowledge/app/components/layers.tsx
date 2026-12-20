import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { DropdownMenu } from "radix-ui";
import { X } from "lucide-react";
import { Button } from "design-system/components/ui/button";

const Surface = createContext<HTMLDivElement | null>(null);

export function KnowledgeSurface({ children }: { children: ReactNode }) {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  return (
    <div className="knowledge-root" ref={setRoot}>
      <Surface.Provider value={root}>
        <div className="knowledge-stage">{children}</div>
      </Surface.Provider>
    </div>
  );
}

export function KnowledgeMenu({ children }: { children: ReactNode }) {
  const root = useContext(Surface);
  if (!root) return null;
  return (
    <DropdownMenu.Portal container={root}>
      <DropdownMenu.Content
        className="knowledge-menu"
        align="end"
        sideOffset={4}
        collisionBoundary={root}
        collisionPadding={8}
      >
        {children}
      </DropdownMenu.Content>
    </DropdownMenu.Portal>
  );
}

interface DialogProps {
  className: string;
  title: ReactNode;
  description: ReactNode;
  icon?: ReactNode;
  busy?: boolean | undefined;
  onClose: () => void;
  children: ReactNode;
}

/** Block only the workspace behind the dialog. Host navigation stays interactive. */
export function KnowledgeDialog({
  className,
  title,
  description,
  icon,
  busy,
  onClose,
  children,
}: DialogProps) {
  const root = useContext(Surface);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  useLayoutEffect(() => {
    const dialog = panel.current;
    if (!dialog || !root) return;
    const stage = root.querySelector<HTMLElement>(":scope > .knowledge-stage")!;
    const previous = root.ownerDocument.activeElement;
    stage.inert = true;
    const input = dialog.querySelector<HTMLElement>(
      "input:not([type=hidden], [type=file], :disabled)",
    );
    (input ?? dialog).focus({ preventScroll: true });
    return () => {
      stage.inert = false;
      if (
        previous instanceof HTMLElement &&
        stage.contains(previous) &&
        dialog.contains(root.ownerDocument.activeElement)
      ) {
        previous.focus({ preventScroll: true });
      }
    };
  }, [root]);
  if (!root) return null;
  return createPortal(
    <div
      className="knowledge-backdrop"
      onClick={(event) => {
        if (!busy && event.target === event.currentTarget) onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        if (!busy) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-labelledby={id}
        aria-describedby={id + "-description"}
        tabIndex={-1}
        className={"knowledge-ui knowledge-dialog " + className}
      >
        <div className="knowledge-dialog-heading">
          {icon && <span className="knowledge-icon-tile">{icon}</span>}
          <div>
            <h2 id={id}>{title}</h2>
            <p id={id + "-description"}>{description}</p>
          </div>
        </div>
        {children}
        {!busy && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="关闭"
            className="knowledge-dialog-close"
            onClick={onClose}
          >
            <X />
          </Button>
        )}
      </div>
    </div>,
    root,
  );
}
