import type { KeyboardEvent, ReactNode, Ref } from "react";
import { cn } from "../lib/utils";
import { StatusBar } from "./layout/status-bar";
import { Button } from "./ui/button";

export type FormActionsProps = {
  onSubmit: () => void;
  onCancel?: () => void;
  status?: ReactNode;
  submitLabel?: string;
  cancelLabel?: string;
  pendingLabel?: string;
  pending?: boolean;
  submitDisabled?: boolean;
  cancelDisabled?: boolean;
};

export function FormActions({
  onSubmit,
  onCancel,
  status,
  submitLabel = "保存",
  cancelLabel = "取消",
  pendingLabel = "保存中",
  pending = false,
  submitDisabled = false,
  cancelDisabled = false,
}: FormActionsProps) {
  return (
    <StatusBar
      actions={
        <>
          {onCancel && (
            <Button type="button" variant="outline" disabled={pending || cancelDisabled} onClick={() => onCancel()}>
              {cancelLabel}
            </Button>
          )}
          <Button
            type="button"
            loading={pending}
            loadingText={pendingLabel}
            disabled={submitDisabled}
            onClick={onSubmit}
          >
            {submitLabel}
          </Button>
        </>
      }
    >
      {status}
    </StatusBar>
  );
}

type FormProps = FormActionsProps & {
  label: string;
  header?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  fieldsRef?: Ref<HTMLFieldSetElement> | undefined;
  onActivate?: (() => void) | undefined;
  /** Enable plain Enter in single-line fields, e.g. for a short dialog. */
  submitOnEnter?: boolean;
};

export function FormFields({
  children,
  fieldsRef,
  onActivate,
  submitOnEnter = false,
  ...actions
}: Pick<
  FormProps,
  "onSubmit" | "pending" | "submitDisabled" | "children" | "onActivate" | "submitOnEnter" | "fieldsRef"
>) {
  function submitFromField(event: KeyboardEvent<HTMLFieldSetElement>) {
    if (event.key !== "Enter" || event.defaultPrevented || event.nativeEvent.isComposing || event.repeat) return;
    const target = event.target;
    // Key events from popovers can bubble through React portals.
    if (!(target instanceof HTMLElement) || !event.currentTarget.contains(target)) return;
    const singleLine =
      target instanceof HTMLInputElement &&
      ["text", "email", "password", "url", "tel", "number"].includes(target.type) &&
      !target.hasAttribute("role") &&
      !target.list;
    const shortcut = event.ctrlKey || event.metaKey;
    if (!(singleLine && (submitOnEnter || shortcut)) && !(target instanceof HTMLTextAreaElement && shortcut)) return;
    event.preventDefault();
    if (!actions.pending && !actions.submitDisabled) actions.onSubmit();
  }
  return (
    <fieldset
      ref={fieldsRef}
      disabled={actions.pending}
      onKeyDown={submitFromField}
      onFocusCapture={onActivate}
      className="grid min-w-0 grid-cols-1 gap-group text-label"
    >
      {children}
    </fieldset>
  );
}

/** Sandboxed apps cannot rely on native form submission. Keep the actions outside the scrolling fieldset. */
export function Form({
  label,
  header,
  children,
  className,
  bodyClassName,
  fieldsRef,
  onActivate,
  submitOnEnter = false,
  ...actions
}: FormProps) {
  return (
    <div
      role="form"
      aria-label={label}
      aria-busy={actions.pending}
      data-slot="form"
      className={cn("flex min-h-0 min-w-0 flex-col", className)}
    >
      {header}
      <div
        data-slot="form-body"
        className={cn("min-h-0 min-w-0 flex-1 overflow-auto overscroll-contain p-inset", bodyClassName)}
      >
        <FormFields {...actions} fieldsRef={fieldsRef} onActivate={onActivate} submitOnEnter={submitOnEnter}>
          {children}
        </FormFields>
      </div>
      <div className="shrink-0 border-t">
        <FormActions {...actions} />
      </div>
    </div>
  );
}
