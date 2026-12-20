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
import { ChevronRight, X } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "design-system/components/ui/select";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "design-system/components/ui/collapsible";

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

export function KnowledgeSelect({
  id,
  label,
  placeholder = "请选择",
  value,
  options,
  onChange,
  disabled,
  required,
}: {
  id?: string;
  label?: string;
  placeholder?: string;
  value: string;
  options: readonly { value: string; label: string }[];
  onChange: (value: string) => void;
  disabled?: boolean;
  required?: boolean;
}) {
  const root = useContext(Surface);
  return (
    <Select
      value={value}
      onValueChange={onChange}
      disabled={!!disabled}
      required={!!required}
    >
      <SelectTrigger id={id} aria-label={label}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      {root && (
        <SelectContent
          container={root}
          position="popper"
          align="start"
          collisionBoundary={root}
          collisionPadding={8}
          onEscapeKeyDown={(event) => event.stopPropagation()}
        >
          {options.map((item) => (
            <SelectItem value={item.value} key={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      )}
    </Select>
  );
}

export function OptionsGroup({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <Collapsible className="knowledge-options">
      <CollapsibleTrigger asChild>
        <Button type="button" variant="ghost" size="sm">
          <ChevronRight />
          {title}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent>{children}</CollapsibleContent>
    </Collapsible>
  );
}

export function KnowledgeMenu({
  children,
  align = "end",
}: {
  children: ReactNode;
  align?: "start" | "end";
}) {
  const root = useContext(Surface);
  if (!root) return null;
  return (
    <DropdownMenu.Portal container={root}>
      <DropdownMenu.Content
        className="knowledge-menu"
        align={align}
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
  description?: ReactNode;
  dismissOnBackdrop?: boolean;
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
  dismissOnBackdrop = true,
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
    const active = root.ownerDocument.activeElement;
    // Menu items disappear as the dialog opens. Restore focus to the row trigger.
    const triggerId = active
      ?.closest(".knowledge-menu")
      ?.getAttribute("aria-labelledby");
    const previous = triggerId
      ? root.ownerDocument.getElementById(triggerId)
      : active;
    // Each surface owns its stack. A child covers its parent without unmounting it.
    const backdrop = dialog.parentElement!;
    const syncLayers = () => {
      const layers = Array.from(
        root.querySelectorAll<HTMLElement>(":scope > .knowledge-backdrop"),
      );
      const top = layers
        .filter((layer) => !layer.hasAttribute("data-closing"))
        .at(-1);
      stage.inert = !!top;
      for (const layer of layers) layer.inert = layer !== top;
      return top ?? stage;
    };
    backdrop.removeAttribute("data-closing");
    syncLayers();
    const input = dialog.querySelector<HTMLElement>(
      "input:not([type=hidden], [type=file], :disabled)",
    );
    (input ?? dialog).focus({ preventScroll: true });
    return () => {
      backdrop.setAttribute("data-closing", "");
      const uncovered = syncLayers();
      if (
        dialog.contains(root.ownerDocument.activeElement) ||
        root.ownerDocument.activeElement === root.ownerDocument.body
      ) {
        // Creating the first base or deleting a row can remove the trigger.
        const target =
          previous instanceof HTMLElement && uncovered.contains(previous)
            ? previous
            : uncovered.querySelector<HTMLElement>(
                '[role="dialog"], .knowledge-picker',
              );
        target?.focus({ preventScroll: true });
      }
    };
  }, [root]);
  if (!root) return null;
  return createPortal(
    <div
      className="knowledge-backdrop"
      onClick={(event) => {
        if (!busy && dismissOnBackdrop && event.target === event.currentTarget)
          onClose();
      }}
      onKeyDown={(event) => {
        if (
          event.key !== "Escape" ||
          event.defaultPrevented ||
          event.currentTarget.inert
        )
          return;
        event.stopPropagation();
        if (!busy) onClose();
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-labelledby={id}
        aria-describedby={description ? id + "-description" : undefined}
        tabIndex={-1}
        className={"knowledge-ui knowledge-dialog " + className}
      >
        <div className="knowledge-dialog-heading">
          {icon && <span className="knowledge-icon-tile">{icon}</span>}
          <div>
            <h2 id={id}>{title}</h2>
            {description && <p id={id + "-description"}>{description}</p>}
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
