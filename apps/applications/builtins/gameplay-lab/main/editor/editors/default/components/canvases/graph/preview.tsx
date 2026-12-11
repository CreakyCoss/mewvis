import { string, type SceneNode } from "../../../../../core/scene/model";
import { NodeIcon } from "../../../../../host/NodeIcon";
import type { ComponentPreview } from "../../../../../core/components/types";

function GraphPreview({ node }: { node: SceneNode }) {
  const body = string(node.props, "body");
  return (
    <article className="graph-preview">
      <NodeIcon type={node.type} size={24} />
      <h2>{node.name}</h2>
      {body && <p>{body}</p>}
      {!node.children.length && <strong>已到达终点</strong>}
    </article>
  );
}

export const graphPreview: ComponentPreview = {
  current(run, view) {
    const id = run.state.selectedChildren[view.id] ?? view.props.entry;
    return view.children.find((child) => child.id === id) ?? view.children[0];
  },
  View: GraphPreview,
};
