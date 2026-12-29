import type { ReactNode } from "react";
import { ArrowUp, Square } from "lucide-react";
import { cn } from "../../lib/utils";
import { InputGroup, InputGroupTextarea, InputGroupButton } from "../ui/input-group";

type FrameProps = {
  children: ReactNode;
  attachments?: ReactNode;
  toolbar?: ReactNode;
  actions: ReactNode;
  className?: string | undefined;
};

/** Rich editors can reuse the same layout and supply their own keyboard behavior. */
export function PromptInputFrame({ children, attachments, toolbar, actions, className }: FrameProps) {
  return (
    <InputGroup className={cn("h-auto flex-col items-stretch gap-1 bg-card p-2", className)}>
      {attachments && <div className="flex min-w-0 flex-wrap gap-1">{attachments}</div>}
      {children}
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{toolbar}</div>
        <div className="ms-auto flex shrink-0 items-center gap-1">{actions}</div>
      </div>
    </InputGroup>
  );
}

export type PromptInputProps = Pick<FrameProps, "className" | "attachments" | "toolbar"> & {
  value: string;
  onValueChange: (text: string) => void;
  onSubmit: (text: string) => void;
  disabled?: boolean;
  busy?: boolean;
  onStop?: () => void;
  placeholder?: string;
  label?: string;
};

export function PromptInput({
  value,
  onValueChange,
  onSubmit,
  disabled,
  busy,
  onStop,
  placeholder = "输入消息",
  label = "消息内容",
  ...frame
}: PromptInputProps) {
  const canSend = !busy && !disabled && !!value.trim();
  const send = () => {
    if (canSend) onSubmit(value);
  };
  return (
    <PromptInputFrame
      {...frame}
      actions={
        busy ? (
          <InputGroupButton
            type="button"
            aria-label="停止生成"
            size="icon-sm"
            variant="secondary"
            disabled={!onStop}
            onClick={onStop}
          >
            <Square aria-hidden className="size-icon-sm fill-current" />
          </InputGroupButton>
        ) : (
          <InputGroupButton
            type="button"
            size="icon-sm"
            variant="default"
            aria-label="发送消息"
            disabled={!canSend}
            onClick={send}
          >
            <ArrowUp aria-hidden />
          </InputGroupButton>
        )
      }
    >
      <InputGroupTextarea
        rows={1}
        className="max-h-40 min-h-10 w-full flex-none px-1"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        disabled={disabled}
        onChange={(event) => onValueChange(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (
            event.key !== "Enter" ||
            event.shiftKey ||
            event.altKey ||
            event.nativeEvent.isComposing ||
            event.keyCode === 229 ||
            event.defaultPrevented
          )
            return;
          event.preventDefault();
          if (!event.repeat) send();
        }}
      />
    </PromptInputFrame>
  );
}
