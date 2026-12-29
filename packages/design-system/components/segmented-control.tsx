import { useId, type ReactNode } from "react";
import { cn } from "../lib/utils";

type SegmentedControlProps<T extends string> = {
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  label: string;
  options: Record<T, ReactNode>;
  value: T;
  onChange: (value: T) => void;
  size?: "default" | "sm";
  disabled?: boolean;
  className?: string;
};

export function SegmentedControl<T extends string>({
  id,
  "aria-describedby": description,
  "aria-invalid": invalid,
  label,
  options,
  value,
  onChange,
  size = "default",
  disabled,
  className,
}: SegmentedControlProps<T>) {
  const name = useId();
  return (
    <div
      role="radiogroup"
      aria-label={label}
      aria-describedby={description}
      aria-invalid={invalid}
      data-slot="segmented-control"
      data-size={size}
      className={cn(
        "inline-flex max-w-full min-w-0 flex-wrap gap-0.5 rounded-control bg-muted p-[3px] aria-invalid:ring aria-invalid:ring-destructive",
        className,
      )}
    >
      {(Object.keys(options) as T[]).map((key) => (
        <label
          key={key}
          className={cn(
            "app-touch-target relative flex max-w-full flex-auto cursor-pointer items-center justify-center gap-1.5 rounded-[max(2px,calc(var(--radius-control)-3px))] text-center font-medium wrap-anywhere whitespace-normal text-muted-foreground transition-colors duration-(--motion-fast) hover:text-foreground has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:outline-2 has-focus-visible:outline-offset-1 has-focus-visible:outline-ring has-disabled:cursor-not-allowed has-disabled:opacity-50 motion-reduce:transition-none pointer-coarse:min-h-(--touch-target)",
            size === "sm"
              ? "min-h-[1.625rem] px-2 text-[13px]"
              : "min-h-[calc(var(--control-height)-6px)] px-3 text-label",
          )}
        >
          <input
            type="radio"
            id={value === key ? id : undefined}
            aria-invalid={value === key ? invalid : undefined}
            aria-describedby={value === key ? description : undefined}
            className="sr-only"
            name={name}
            value={key}
            disabled={disabled}
            checked={value === key}
            onChange={() => onChange(key)}
          />
          {options[key]}
        </label>
      ))}
    </div>
  );
}
