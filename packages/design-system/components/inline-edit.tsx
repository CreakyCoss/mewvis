import { useId, useLayoutEffect, useRef, useState } from "react";
import { Check, Pencil, X } from "lucide-react";
import { cn } from "../lib/utils";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type InlineEditProps = {
  label: string;
  value: string;
  onSave: (value: string) => void | Promise<void>;
  validate?: (value: string) => string | undefined;
  maxLength?: number;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
};

/** Explicit commit and cancel keep drafts intact when focus moves elsewhere. */
export function InlineEdit({
  label,
  value,
  onSave,
  validate,
  maxLength,
  placeholder = "未填写",
  disabled,
  className,
}: InlineEditProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const errorId = useId();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restore = useRef(false);
  const editing = draft !== null;

  useLayoutEffect(() => {
    if (editing) input.current?.select();
    else if (restore.current) trigger.current?.focus({ preventScroll: true });
    restore.current = false;
  }, [editing]);

  function close() {
    restore.current = true;
    setDraft(null);
    setError("");
  }
  async function commit() {
    if (draft === null || pending || disabled) return;
    const next = draft.trim();
    if (next === value) return close();
    const invalid = validate?.(next);
    if (invalid) {
      setError(invalid);
      input.current?.focus();
      return;
    }
    setPending(true);
    try {
      await onSave(next);
      close();
    } catch {
      setError("保存失败，请重试。");
      input.current?.focus();
    } finally {
      setPending(false);
    }
  }

  return (
    <div data-slot="inline-edit" className={cn("min-w-0 text-label", className)}>
      {draft === null ? (
        <button
          type="button"
          className="app-touch-target app-control-focus flex min-h-control pointer-coarse:min-h-(--touch-target) max-w-full cursor-pointer items-center gap-2 rounded-control px-1 text-start hover:bg-muted disabled:cursor-default"
          ref={trigger}
          aria-label={"编辑" + label + "，" + (value || placeholder)}
          disabled={disabled}
          onClick={() => setDraft(value)}
        >
          <span className={cn("min-w-0 wrap-anywhere", !value && "text-muted-foreground")}>{value || placeholder}</span>
          {!disabled && <Pencil aria-hidden className="size-icon-sm shrink-0 text-muted-foreground" />}
        </button>
      ) : (
        <>
          <div className="flex min-w-0 items-center gap-1" aria-busy={pending}>
            <Input
              ref={input}
              aria-label={label}
              maxLength={maxLength}
              value={draft}
              readOnly={pending}
              disabled={disabled}
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
              onChange={(event) => {
                setDraft(event.target.value);
                setError("");
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== "Escape") return;
                event.stopPropagation();
                if (event.nativeEvent.isComposing || event.repeat) return;
                event.preventDefault();
                if (pending) return;
                if (event.key === "Escape") close();
                else void commit();
              }}
            />
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={"保存" + label}
              disabled={disabled}
              loading={pending}
              onClick={commit}
            >
              <Check aria-hidden />
            </Button>
            <Button
              type="button"
              size="icon-sm"
              variant="ghost"
              aria-label={"取消编辑" + label}
              disabled={pending}
              onClick={close}
            >
              <X aria-hidden />
            </Button>
          </div>
          {error && (
            <p role="alert" id={errorId} className="mt-1 text-caption text-destructive">
              {error}
            </p>
          )}
        </>
      )}
    </div>
  );
}
