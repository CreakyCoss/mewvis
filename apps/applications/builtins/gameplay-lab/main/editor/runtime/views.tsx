import type { ComponentType } from "react";
import { NodeIcon } from "../components/NodeIcon";
import { string, type SceneNode } from "../scene/model";
import { selectedChild, type Run } from "./session";

interface PreviewView {
  current(run: Run, view: SceneNode): SceneNode | undefined;
  View: ComponentType<{ node: SceneNode }>;
}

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

export const previewViews: Readonly<Record<string, PreviewView | undefined>> = {
  story: { current: selectedChild, View: StoryPreview },
};
