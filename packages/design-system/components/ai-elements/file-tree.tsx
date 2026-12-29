import { File, FileMinus2, FilePenLine, FilePlus2, Folder } from "lucide-react";
import { useMemo } from "react";
import { Tree, type TreeNode } from "../collection/tree";
import { cn } from "../../lib/utils";

const changes = {
  added: { icon: FilePlus2, label: "新增", color: "text-success" },
  modified: { icon: FilePenLine, label: "修改", color: "text-primary" },
  deleted: { icon: FileMinus2, label: "删除", color: "text-destructive" },
};
export type FileTreeNode = {
  id: string;
  name: string;
  change?: keyof typeof changes;
  children?: readonly FileTreeNode[];
};

function nodes(items: readonly FileTreeNode[]): TreeNode[] {
  return items.map(({ name, id, change, children }) => {
    const state = change && changes[change];
    const Icon = state?.icon ?? (children ? Folder : File);
    return {
      id,
      label: state ? name + " · " + state.label : name,
      icon: <Icon className={state?.color ?? "text-muted-foreground"} />,
      ...(children && { children: nodes(children) }),
    };
  });
}

type FileTreeProps = {
  items: readonly FileTreeNode[];
  value?: string;
  onValueChange: (id: string) => void;
  label?: string;
  className?: string;
};
export function FileTree({ items, value, label = "文件变更", onValueChange, className }: FileTreeProps) {
  const entries = useMemo(() => nodes(items), [items]);
  return (
    <Tree label={label} className={cn("w-full", className)} nodes={entries} value={value} onChange={onValueChange} />
  );
}
