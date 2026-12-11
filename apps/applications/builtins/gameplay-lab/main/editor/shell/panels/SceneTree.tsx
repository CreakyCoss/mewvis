import { ChevronDown, ChevronRight } from "lucide-react";
import { useState } from "react";
import { NodeIcon } from "../NodeIcon";
import type { ComponentRegistry } from "../../core/components/registry";
import type { SceneNode } from "../../core/scene/model";

export function SceneTree({
  registry,
  node,
  selected,
  select,
}: {
  registry: ComponentRegistry;
  node: SceneNode;
  selected: string;
  select(id: string): void;
}) {
  const definition = registry.components[node.type];
  const [expanded, setExpanded] = useState(!definition?.collapsedByDefault);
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
          <NodeIcon definition={definition} props={node.props} />
          <span>{node.name || "未命名"}</span>
        </button>
      </div>
      {hasChildren && expanded && (
        <ul>
          {node.children.map((child) => (
            <SceneTree
              key={child.id}
              registry={registry}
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
