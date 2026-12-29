import { Clock3 } from "lucide-react";
import { cn } from "../lib/utils";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./ui/select";

type TimePickerProps = {
  id?: string;
  label: string;
  /** Local, zero-padded HH:mm. Use an empty string for no selection. */
  value: string;
  onChange: (value: string) => void;
  minuteStep?: 5 | 10 | 15 | 20 | 30 | 60;
  min?: string;
  max?: string;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

const pad = (n: number) => String(n).padStart(2, "0");

/** For scheduled time slots. Use Input type="time" for unrestricted entry. */
export function TimePicker({
  label,
  value,
  onChange,
  minuteStep = 30,
  min = "00:00",
  max = "23:59",
  disabled,
  className,
  ...props
}: TimePickerProps) {
  const slots: string[] = [];
  for (let i = 0; i < 1440; i += Math.max(1, minuteStep)) {
    const time = pad(Math.floor(i / 60)) + ":" + pad(i % 60);
    if (time >= min && time <= max) slots.push(time);
  }
  return (
    <Select value={value} onValueChange={onChange} disabled={disabled || !slots.length}>
      <SelectTrigger aria-label={label} className={cn("tabular-nums", className)} {...props}>
        <Clock3 aria-hidden />
        <SelectValue placeholder="选择时间">{value || undefined}</SelectValue>
      </SelectTrigger>
      <SelectContent className="max-h-[min(18rem,var(--radix-select-content-available-height))] min-w-28">
        {slots.map((time) => (
          <SelectItem key={time} value={time} className="tabular-nums pointer-coarse:min-h-(--touch-target)">
            {time}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
