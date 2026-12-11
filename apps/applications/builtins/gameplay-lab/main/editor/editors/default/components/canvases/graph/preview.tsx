import { string } from "../../../../../core/scene/model";
import { ScrollText } from "lucide-react";
import type { ComponentPreview } from "../../../../../core/components/types";

const GraphPreview: ComponentPreview["View"] = ({ node, iconFor }) => {
  const Icon = iconFor?.(node) ?? ScrollText;
  const body = string(node.props, "body");
  return (
    <article className="graph-preview">
      <Icon size={24} strokeWidth={1.65} aria-hidden />
      <h2>{node.name}</h2>
      {body && <p>{body}</p>}
      {!node.children.length && <strong>已到达终点</strong>}
    </article>
  );
};

export const graphPreview: ComponentPreview = {
  current(run, view) {
    const id = run.state.selectedChildren[view.id] ?? view.props.entry;
    return view.children.find((child) => child.id === id) ?? view.children[0];
  },
  View: GraphPreview,
};
