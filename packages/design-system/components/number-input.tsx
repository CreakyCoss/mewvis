import { NumberField } from "@base-ui/react/number-field";
import { Minus, Plus } from "lucide-react";
import { cn } from "../lib/utils";

type NumberInputProps = Pick<
  NumberField.Root.Props,
  | "id"
  | "name"
  | "inputRef"
  | "min"
  | "max"
  | "step"
  | "format"
  | "locale"
  | "disabled"
  | "required"
  | "readOnly"
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "onValueCommitted"
> & {
  label: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  className?: string;
};

const stepper =
  "app-touch-target app-control-focus grid h-control w-control shrink-0 cursor-pointer place-items-center rounded-control text-muted-foreground hover:bg-muted hover:text-foreground data-disabled:cursor-not-allowed data-disabled:opacity-40";

export function NumberInput({
  label,
  className,
  "aria-describedby": description,
  "aria-invalid": invalid,
  ...props
}: NumberInputProps) {
  return (
    <NumberField.Root data-slot="number-input" className={cn("w-36 min-w-0 max-w-full", className)} {...props}>
      <NumberField.Group
        data-invalid={invalid || undefined}
        className="flex min-w-0 items-center rounded-control border border-input bg-card shadow-xs focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 data-invalid:border-destructive"
      >
        <NumberField.Decrement aria-label={"减少" + label} className={stepper}>
          <Minus aria-hidden className="size-icon" />
        </NumberField.Decrement>
        <NumberField.Input
          aria-label={label}
          aria-describedby={description}
          aria-invalid={invalid}
          className="h-control min-w-0 flex-1 text-center text-label tabular-nums outline-none disabled:opacity-50 pointer-coarse:text-base"
        />
        <NumberField.Increment aria-label={"增加" + label} className={stepper}>
          <Plus aria-hidden className="size-icon" />
        </NumberField.Increment>
      </NumberField.Group>
    </NumberField.Root>
  );
}
