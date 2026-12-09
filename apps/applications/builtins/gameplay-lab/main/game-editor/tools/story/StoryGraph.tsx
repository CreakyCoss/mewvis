import { BookOpen, Flag, GitBranch, Trophy } from "lucide-react";
import { useId, type Ref } from "react";
import {
  storyNodeHeight,
  storyNodeWidth,
  type storyGraphLayout,
} from "./story-graph-layout";

type Layout = ReturnType<typeof storyGraphLayout>;
type Point = Layout["nodes"][number];

function edgePath(from: Point, to: Point) {
  const y = from.y + storyNodeHeight / 2;
  if (from === to) {
    const x = from.x + storyNodeWidth;
    return `M ${x} ${y} C ${x + 32} ${y}, ${x + 32} ${from.y - 22}, ${x - 28} ${from.y - 22} Q ${x - 48} ${from.y - 22} ${x - 48} ${from.y - 2}`;
  }
  const targetY = to.y + storyNodeHeight / 2;
  if (from.x < to.x) {
    const x = from.x + storyNodeWidth;
    const mid = (x + to.x) / 2;
    return `M ${x} ${y} C ${mid} ${y}, ${mid} ${targetY}, ${to.x} ${targetY}`;
  }
  if (from.x === to.x) {
    const x = from.x + storyNodeWidth;
    return `M ${x} ${y} C ${x + 36} ${y}, ${x + 36} ${targetY}, ${x} ${targetY}`;
  }
  const top = Math.min(from.y, to.y) - 19;
  return `M ${from.x + 54} ${from.y} C ${from.x + 54} ${top}, ${to.x + 85} ${top}, ${to.x + 85} ${to.y}`;
}

export function StoryGraph({
  layout,
  startNode,
  selectedId,
  linking,
  pan,
  scale,
  graphRef,
  select,
}: {
  layout: Layout;
  startNode: string;
  selectedId: string;
  linking: boolean;
  pan: boolean;
  scale: number;
  graphRef: Ref<HTMLDivElement>;
  select(id: string): void;
}) {
  const arrow = useId();
  if (!layout.nodes.length)
    return (
      <div className="story-graph-empty">
        <GitBranch size={26} aria-hidden="true" />
        <p>添加剧情，建立故事的起点。</p>
      </div>
    );
  return (
    <div
      ref={graphRef}
      className="story-graph"
      role="group"
      aria-label={linking ? "选择目标剧情" : "剧情流程图"}
      style={{ width: layout.width, height: layout.height, zoom: scale }}
    >
      <svg
        className="story-graph-edges"
        width={layout.width}
        height={layout.height}
        aria-hidden="true"
      >
        <defs>
          <marker
            id={arrow}
            markerWidth="8"
            markerHeight="8"
            refX="7"
            refY="4"
            orient="auto"
          >
            <path
              d="M 1 1 L 7 4 L 1 7"
              fill="none"
              stroke="context-stroke"
              strokeWidth="1.4"
            />
          </marker>
        </defs>
        {layout.edges.map(({ from, to }) => (
          <path
            key={`${from.node.id}/${to.node.id}`}
            d={edgePath(from, to)}
            data-active={
              from.node.id === selectedId || to.node.id === selectedId
            }
            markerEnd={`url(#${arrow})`}
          />
        ))}
      </svg>
      {layout.nodes.map(({ node, x, y, reachable, unresolved }) => {
        const start = node.id === startNode;
        const Icon = start ? Flag : node.ending ? Trophy : BookOpen;
        return (
          <button
            key={node.id}
            type="button"
            className="story-graph-node"
            data-story-node={node.id}
            data-ending={node.ending}
            aria-pressed={node.id === selectedId}
            aria-label={`${linking ? "连接到" : "选择"} ${node.title || "未命名剧情"}${start ? "，起点" : ""}${node.ending ? "，结局" : ""}${!reachable ? "，从起点不可达" : ""}`}
            style={{
              left: x,
              top: y,
              width: storyNodeWidth,
              height: storyNodeHeight,
            }}
            onClick={() => {
              if (!pan) select(node.id);
            }}
          >
            <span className="story-graph-node-meta">
              <Icon size={14} aria-hidden="true" />
              {start ? "起点" : node.ending ? "结局" : "剧情"}
              {!reachable && <span>未接入</span>}
            </span>
            <strong>{node.title || "未命名剧情"}</strong>
            <small>
              {unresolved
                ? `${unresolved} 个未连接选项`
                : `${node.choices.length} 个选项`}
            </small>
          </button>
        );
      })}
    </div>
  );
}
