import { selectedChild } from "../../../runtime/session";
import { string, type SceneNode } from "../../../scene/model";
import { NodeIcon } from "../../NodeIcon";
import type { ComponentPreview } from "../../types";

function StoryPreview({ node }: { node: SceneNode }) {
  return (
    <article className="story-preview">
      <NodeIcon type={node.type} size={24} />
      <h2>{node.name}</h2>
      <p>{string(node.props, "body")}</p>
      {!node.children.length && <strong>故事结束</strong>}
    </article>
  );
}

export const storyPreview: ComponentPreview = {
  current: selectedChild,
  View: StoryPreview,
};
