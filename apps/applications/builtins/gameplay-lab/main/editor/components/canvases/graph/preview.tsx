import { selectedChild } from "../../../runtime/session";
import { string, type SceneNode } from "../../../scene/model";
import { NodeIcon } from "../../NodeIcon";
import type { ComponentPreview } from "../../types";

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
  current: selectedChild,
  View: GraphPreview,
};
