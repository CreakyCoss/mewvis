import { ScrollText } from "lucide-react";
import type { CSSProperties } from "react";
import { position, string } from "../../../../../core/scene/model";
import type {
  ComponentEditor,
  ComponentEditorProps,
} from "../../../../../core/components/types";

import "./styles.css";

const cardWidth = 166;
const cardCenterY = 38;

function GraphEditor({
  node,
  selected,
  select,
  drop,
  drag,
  iconFor,
}: ComponentEditorProps) {
  const nodes = node.children;
  const positions = new Map(
    nodes.map((item) => [item.id, position(item.props)]),
  );
  const connections = nodes.flatMap((item) => {
    const from = position(item.props);
    return item.children.flatMap((connection) => {
      const to = positions.get(string(connection.props, "target"));
      if (!to) return [];
      const dx = to.x - from.x;
      const dy = to.y - from.y;
      return [
        {
          id: connection.id,
          left: from.x + cardWidth / 2,
          top: from.y + cardCenterY,
          width: Math.hypot(dx, dy),
          transform: `rotate(${Math.atan2(dy, dx)}rad)`,
        },
      ];
    });
  });

  return (
    <div className="graph-scroll">
      <div
        className="graph-surface"
        style={{
          minWidth: Math.max(
            560,
            ...nodes.map(({ props }) => position(props).x + cardWidth + 36),
          ),
          minHeight: Math.max(
            410,
            ...nodes.map(({ props }) => position(props).y + 106),
          ),
        }}
        aria-label={node.name}
        onDragOver={(event) => {
          if (drop && drag?.accepts(event.dataTransfer)) event.preventDefault();
        }}
        onDrop={(event) => {
          const item = drag?.read(event.dataTransfer);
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
        {nodes.map((item) => {
          const { x, y } = position(item.props);
          const Icon = iconFor?.(item) ?? ScrollText;
          return (
            <button
              key={item.id}
              type="button"
              className={`graph-node ${selected === item.id ? "is-selected" : ""}`}
              style={
                {
                  left: x,
                  top: y,
                  "--node-width": `${cardWidth}px`,
                } as CSSProperties
              }
              aria-pressed={selected === item.id}
              draggable={!!drop && !!drag}
              onClick={() => select?.(item.id)}
              onDragStart={(event) =>
                drag?.start(event.dataTransfer, { id: item.id })
              }
            >
              <span>
                <Icon size={16} strokeWidth={1.65} aria-hidden />
                <strong>{item.name}</strong>
              </span>
              <small>
                {item.children.length
                  ? `${item.children.length} 个连接`
                  : "无连接"}
              </small>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export const graphEditor: ComponentEditor = {
  View: GraphEditor,
  summary: () => "节点图",
  hint: "拖动节点调整布局。为连接设置目标节点后即可连线。",
  placement: {
    supports: (view, parent) => view.id === parent.id,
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
