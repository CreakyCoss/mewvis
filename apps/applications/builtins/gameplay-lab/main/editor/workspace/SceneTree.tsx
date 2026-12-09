import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { NodeIcon } from "../components/NodeIcon";
import type { SceneNode } from "../scene/model";

export function SceneTree({
  node,
  selected,
  select,
}: {
  node: SceneNode;
  selected: string;
  select(id: string): void;
}) {
  const [expanded, setExpanded] = useState(node.type !== "route");
  const hasChildren = node.children.length > 0;
  return (
    <li>
      <div className={`tree-row ${node.id === selected ? "is-selected" : ""}`}>
        {hasChildren ? (
          <button
            type="button"
            className="tree-toggle"
            aria-label={`${expanded ? "折叠" : "展开"} ${node.name}`}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        ) : (
          <span className="tree-indent" />
        )}
        <button
          type="button"
          className="tree-select"
          aria-current={node.id === selected ? "true" : undefined}
          onClick={() => select(node.id)}
        >
          <NodeIcon type={node.type} props={node.props} />
          <span>{node.name || "未命名"}</span>
        </button>
      </div>
      {hasChildren && expanded && (
        <ul>
          {node.children.map((child) => (
            <SceneTree
              key={child.id}
              node={child}
              selected={selected}
              select={select}
            />
          ))}
        </ul>
      )}
    </li>
  );
}
