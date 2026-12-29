import { cn } from "../lib/utils";
import {
  Combobox,
  ComboboxChip,
  ComboboxChips,
  ComboboxChipsInput,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxItem,
  ComboboxList,
  useComboboxAnchor,
} from "./ui/combobox";

type MultiSelectProps = {
  label: string;
  options: readonly { value: string; label: string; disabled?: boolean }[];
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

/** Store stable option keys, while searching and announcing the labels. */
export function MultiSelect({
  label,
  options,
  value,
  onChange,
  placeholder = "搜索并选择",
  disabled,
  className,
  ...props
}: MultiSelectProps) {
  const anchor = useComboboxAnchor();
  const byKey = new Map(options.map((option) => [option.value, option]));
  const display = (key: string) => byKey.get(key)?.label ?? key;
  return (
    <Combobox
      multiple
      items={options.map((option) => option.value)}
      value={value}
      onValueChange={(next, event) => {
        // Escape dismisses search. Clearing all the chips is a separate user action.
        if (event.reason === "escape-key") {
          event.cancel();
          event.allowPropagation();
        } else onChange(next);
      }}
      itemToStringLabel={display}
      disabled={disabled}
    >
      <ComboboxChips
        ref={anchor}
        data-slot="multi-select"
        className={cn("w-full min-w-0 rounded-control bg-card", className)}
      >
        {value.map((key) => (
          <ComboboxChip
            key={key}
            className="max-w-full pointer-coarse:h-(--touch-target)"
            removeLabel={"移除" + display(key)}
          >
            <span className="truncate">{display(key)}</span>
          </ComboboxChip>
        ))}
        <ComboboxChipsInput
          {...props}
          aria-label={label}
          placeholder={value.length ? "" : placeholder}
          className="min-w-[min(6rem,100%)] text-label pointer-coarse:min-h-(--touch-target) pointer-coarse:text-base"
        />
      </ComboboxChips>
      <ComboboxContent anchor={anchor}>
        <ComboboxEmpty>没有匹配的选项</ComboboxEmpty>
        <ComboboxList>
          {(key: string) => (
            <ComboboxItem
              key={key}
              value={key}
              disabled={byKey.get(key)?.disabled}
              className="wrap-anywhere pointer-coarse:min-h-(--touch-target)"
            >
              {display(key)}
            </ComboboxItem>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
