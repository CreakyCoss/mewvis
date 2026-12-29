import { useState } from "react";
import { CalendarDays } from "lucide-react";
import type { Matcher } from "react-day-picker";
import { zhCN } from "react-day-picker/locale";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type DatePickerProps = {
  label: string;
  id?: string;
  value: Date | undefined;
  onChange: (value: Date | undefined) => void;
  disabled?: boolean;
  disabledDates?: Matcher | Matcher[];
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
  className?: string;
};

/** Dates are local calendar days. Selecting the same day again clears the value. */
export function DatePicker({ label, value, onChange, disabled, disabledDates, ...props }: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const date = value?.toLocaleDateString("zh-CN", { dateStyle: "long" });
  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-slot="date-picker"
          disabled={disabled}
          {...props}
          aria-label={date ? label + "，" + date : label}
        >
          <CalendarDays aria-hidden />
          <span className="truncate">{date ?? label}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        aria-label={label}
        className="w-[min(296px,calc(100vw-24px))] overflow-auto p-0 [container-type:inline-size] max-h-(--radix-popover-content-available-height)"
        collisionPadding={8}
      >
        <Calendar
          autoFocus
          locale={zhCN}
          mode="single"
          selected={value}
          {...(value && { defaultMonth: value })}
          {...(disabledDates && { disabled: disabledDates })}
          onSelect={(next) => {
            onChange(next);
            setOpen(false);
          }}
          className="rounded-panel bg-card p-2 [--cell-size:clamp(26px,13cqw,40px)]"
        />
      </PopoverContent>
    </Popover>
  );
}
