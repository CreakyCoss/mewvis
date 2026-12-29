import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuLabel,
  DropdownMenuRadioItem,
  DropdownMenuGroup,
} from "../ui/dropdown-menu";

export type ModelOption = {
  value: string;
  label: string;
  selectedLabel?: string;
  description?: string;
  group?: string;
  disabled?: boolean;
};
export type ModelSelectorProps = {
  options: readonly ModelOption[];
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
  className?: string;
  label?: string;
};

/** Values are supplied by the caller. Losing an option never selects a replacement. */
export function ModelSelector({
  options,
  value,
  onValueChange,
  disabled,
  label = "模型",
  className,
}: ModelSelectorProps) {
  const current = options.find((item) => item.value === value);
  const text =
    current?.selectedLabel ||
    current?.label ||
    (!options.length ? "暂无可用" + label : value ? "当前" + label + "不可用" : "选择" + label);
  const groups = new Map<string, ModelOption[]>();
  for (const option of options) {
    const group = option.group ?? "";
    const items = groups.get(group);
    if (items) items.push(option);
    else groups.set(group, [option]);
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={disabled || !options.length}
          className={cn("min-w-0 max-w-full shrink px-2 text-label", className)}
          aria-label={label + "，" + text}
          title={text}
        >
          <span className="truncate">{text}</span>
          <ChevronDown className="size-icon-sm text-muted-foreground" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 max-w-[calc(100vw-1.5rem)]">
        <DropdownMenuRadioGroup
          aria-label={label}
          value={value}
          onValueChange={(next) => {
            if (next !== value) onValueChange(next);
          }}
        >
          {[...groups].map(([group, items]) => (
            <DropdownMenuGroup key={group}>
              {group && <DropdownMenuLabel>{group}</DropdownMenuLabel>}
              {items.map((item) => (
                <DropdownMenuRadioItem
                  key={item.value}
                  value={item.value}
                  disabled={!!item.disabled}
                  textValue={item.label}
                  className="app-touch-target"
                >
                  <span className="grid min-w-0 gap-0.5 whitespace-normal wrap-anywhere">
                    <span>{item.label}</span>
                    {item.description && <span className="text-caption text-muted-foreground">{item.description}</span>}
                  </span>
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
