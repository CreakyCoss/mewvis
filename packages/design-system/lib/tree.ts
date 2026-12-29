import type { ReactNode } from "react";

export type TreeNode = {
  /** IDs must be unique across the entire tree. */
  id: string;
  label: string;
  icon?: ReactNode;
  disabled?: boolean;
  children?: readonly TreeNode[];
};

export function treePath(nodes: readonly TreeNode[], id: string | undefined): TreeNode[] {
  if (id === undefined) return [];
  for (const node of nodes) {
    if (node.id === id) return [node];
    if (!node.children?.length) continue;
    const path = treePath(node.children, id);
    if (path.length) return [node, ...path];
  }
  return [];
}

export function visibleTree(nodes: readonly TreeNode[], expanded: ReadonlySet<string>) {
  const rows: { node: TreeNode; level: number; parent: string | undefined; position: number; size: number }[] = [];
  function add(group: readonly TreeNode[], level: number, parent?: string) {
    group.forEach((node, index) => {
      rows.push({ node, level, parent, position: index + 1, size: group.length });
      if (node.children && expanded.has(node.id)) add(node.children, level + 1, node.id);
    });
  }
  add(nodes, 1);
  return rows;
}
