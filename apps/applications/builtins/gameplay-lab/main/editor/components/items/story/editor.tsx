import type { CSSProperties } from "react";
import { position, string } from "../../../scene/model";
import { isNodeDrag, readDrag, startDrag } from "../../../workspace/drag";
import { NodeIcon } from "../../NodeIcon";
import type { ComponentEditor, ComponentEditorProps } from "../../types";

const cardWidth = 166;
const cardCenterY = 38;

function StoryEditor({ node, selected, select, drop }: ComponentEditorProps) {
  const passages = node.children;
  const positions = new Map(
    passages.map((passage) => [passage.id, position(passage.props)]),
  );
  const connections = passages.flatMap((passage) =>
    passage.children.flatMap((choice) => {
      const from = positions.get(passage.id);
      const to = positions.get(string(choice.props, "target"));
      if (!from || !to) return [];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      return [
        {
          id: choice.id,
          left: from.x + cardWidth / 2,
          top: from.y + cardCenterY,
          width: Math.hypot(dx, dy),
          transform: `rotate(${Math.atan2(dy, dx)}rad)`,
        },
      ];
    }),
  );

  return (
    <div className="graph-scroll">
      <div
        className="graph-surface"
        style={{
          minWidth: Math.max(
            560,
            ...passages.map(({ props }) => position(props).x + cardWidth + 36),
          ),
          minHeight: Math.max(
            410,
            ...passages.map(({ props }) => position(props).y + 106),
          ),
        }}
        aria-label={node.name}
        onDragOver={(event) => {
          if (drop && isNodeDrag(event.dataTransfer)) event.preventDefault();
        }}
        onDrop={(event) => {
          const item = readDrag(event.dataTransfer);
          if (!drop || !item) return;
          event.preventDefault();
          const bounds = event.currentTarget.getBoundingClientRect();
          drop(item, {
            x: event.clientX - bounds.left - 20,
            y: event.clientY - bounds.top - 18,
          });
        }}
      >
        {connections.map(({ id, ...style }) => (
          <span
            key={id}
            className="graph-edge"
            style={style}
            aria-hidden="true"
          />
        ))}
        {passages.map((passage) => {
          const { x, y } = position(passage.props);
          return (
            <button
              key={passage.id}
              type="button"
              className={`graph-node ${selected === passage.id ? "is-selected" : ""}`}
              style={
                {
                  left: x,
                  top: y,
                  "--node-width": `${cardWidth}px`,
                } as CSSProperties
              }
              aria-pressed={selected === passage.id}
              draggable={!!drop}
              onClick={() => select?.(passage.id)}
              onDragStart={(event) =>
                startDrag(event.dataTransfer, { id: passage.id })
              }
            >
              <span>
                <NodeIcon type="passage" />
                <strong>{passage.name}</strong>
              </span>
              <small>
                {passage.children.length
                  ? `${passage.children.length} 个选项`
                  : "结局"}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const storyEditor: ComponentEditor = {
  View: StoryEditor,
  summary: () => "节点图",
  hint: "拖动段落布局。在场景树中添加选项，设置目标即可连线。",
  placement: {
    nodeTypes: ["passage"],
    resolve(_, { x, y }) {
      if (
        typeof x !== "number" ||
        typeof y !== "number" ||
        !Number.isFinite(x) ||
        !Number.isFinite(y)
      )
        return;
      return {
        x: Math.max(0, Math.min(2400, Math.round(x))),
        y: Math.max(0, Math.min(1600, Math.round(y))),
      };
    },
    initial(_, parent) {
      return {
        x: 24 + (parent.children.length % 3) * 204,
        y: 32 + Math.floor(parent.children.length / 3) * 132,
      };
    },
  },
};
