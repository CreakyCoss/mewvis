import { useImperativeHandle, useRef, type ComponentProps } from "react";
import { Search, X } from "lucide-react";
import { cn } from "../lib/utils";
import { Input } from "./ui/input";

type SearchInputProps = Omit<ComponentProps<"input">, "value" | "defaultValue" | "onChange" | "type"> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  clearLabel?: string;
  containerClassName?: string;
};

export function SearchInput({
  ref,
  label,
  value,
  onChange,
  clearLabel = "清空搜索",
  containerClassName,
  className,
  onKeyDown,
  ...props
}: SearchInputProps) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current!, []);
  function clear() {
    onChange("");
    input.current?.focus({ preventScroll: true });
  }
  return (
    <div data-slot="search-input" className={cn("relative flex w-full min-w-0 items-center", containerClassName)}>
      <Search aria-hidden className="pointer-events-none absolute left-3 size-icon text-muted-foreground" />
      <Input
        ref={input}
        role="searchbox"
        autoComplete="off"
        aria-label={label}
        placeholder={label}
        {...props}
        value={value}
        className={cn("bg-card pr-11 pl-9", className)}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          onKeyDown?.(event);
          if (event.key === "Escape" && value && !props.readOnly && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.stopPropagation();
            clear();
          }
        }}
      />
      {value && !props.readOnly && (
        <button
          type="button"
          aria-label={clearLabel}
          disabled={props.disabled}
          className="app-control-focus app-touch-target absolute right-0 grid h-full w-10 cursor-pointer place-items-center rounded-control text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
          onClick={clear}
        >
          <X aria-hidden className="size-icon" />
        </button>
      )}
    </div>
  );
}
