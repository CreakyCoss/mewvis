import { useState } from "react";
import { ChevronsUpDown } from "lucide-react";
import { treePath } from "../lib/tree";
import { cn } from "../lib/utils";
import { Tree, type TreeNode } from "./collection/tree";
import { Button } from "./ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";

type TreeSelectProps = {
  label: string;
  nodes: readonly TreeNode[];
  value?: string | undefined;
  onChange: (id: string) => void;
  id?: string;
  disabled?: boolean;
  className?: string;
  "aria-describedby"?: string;
  "aria-invalid"?: boolean;
};

export function TreeSelect({ label, nodes, value, onChange, className, disabled, ...props }: TreeSelectProps) {
  const [open, setOpen] = useState(false);
  const path = treePath(nodes, value);
  const selected = path.at(-1);
  const breadcrumb = path.map((node) => node.label).join(" / ");
  return (
    <Popover open={open && !disabled} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          data-slot="tree-select"
          disabled={disabled || !nodes.length}
          aria-label={selected ? label + "，" + breadcrumb : label}
          title={breadcrumb || label}
          className={cn("min-w-0 max-w-full justify-between font-normal", className)}
          {...props}
        >
          <span className="truncate">{selected?.label ?? label}</span>
          <ChevronsUpDown aria-hidden className="text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        aria-label={label}
        className="w-64 max-w-(--radix-popover-content-available-width) p-1"
      >
        <Tree
          label={label}
          className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-1rem))]"
          nodes={nodes}
          value={value}
          onChange={(id) => {
            onChange(id);
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
