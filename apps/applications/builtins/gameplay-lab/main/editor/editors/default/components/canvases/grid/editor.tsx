import { useState, type CSSProperties } from "react";
import {
  descendants,
  number,
  position,
  string,
  type SceneNode,
} from "../../../../../core/scene/model";
import {
  isNodeDrag,
  readDrag,
  startDrag,
} from "../../../../../host/workspace/drag";
import { NodeIcon } from "../../../../../host/NodeIcon";
import type {
  ComponentEditor,
  ComponentEditorProps,
} from "../../../../../core/components/types";
import { inGrid } from "./definition";

function GridEditor({
  node,
  selected,
  values,
  select,
  drop,
}: ComponentEditorProps) {
  const [over, setOver] = useState<number | null>(null);
  const width = number(node.props, "width");
  const height = number(node.props, "height");
  const placed = new Map<string, SceneNode[]>();
  const pathTiles = new Set<string>();

  for (const item of descendants(node)) {
    if (item.type === "route") {
      for (const { id } of item.children) pathTiles.add(id);
      continue;
    }
    if (item.type !== "tile" && item.type !== "actor") continue;
    const props = values?.[item.id] ?? item.props;
    if (props.visible === false) continue;
    const { x, y } = position(props);
    const key = `${x},${y}`;
    const existing = placed.get(key) ?? [];
    existing.push(item);
    placed.set(key, existing);
  }

  return (
    <div className="grid-scroll">
      <div className="map-wrap">
        <div
          className="map-axis"
          style={{ "--columns": width } as CSSProperties}
          aria-hidden="true"
        >
          {Array.from({ length: width }, (_, x) => (
            <span key={x}>{String(x + 1).padStart(2, "0")}</span>
          ))}
        </div>
        <div className="grid-layout">
          <div className="map-axis-y" aria-hidden="true">
            {Array.from({ length: height }, (_, y) => (
              <span key={y}>{String(y + 1).padStart(2, "0")}</span>
            ))}
          </div>
          <div
            className="map-grid"
            style={{ "--columns": width } as CSSProperties}
            aria-label={node.name}
          >
            {Array.from({ length: width * height }, (_, index) => {
              const point = { x: index % width, y: Math.floor(index / width) };
              const objects = placed.get(`${point.x},${point.y}`) ?? [];
              const tile = objects.find(({ type }) => type === "tile");
              const actor = objects.find(({ type }) => type === "actor");
              const top = actor ?? tile;
              const chosen = objects.some(({ id }) => id === selected);
              const traits = [
                "map-cell",
                tile && `surface-${string(tile.props, "surface")}`,
                tile && pathTiles.has(tile.id) && "on-route",
                tile && tile.behaviors.length > 0 && "has-behavior",
                chosen && "is-selected",
                over === index && "is-drop-target",
              ]
                .filter(Boolean)
                .join(" ");
              const label = `第 ${point.y + 1} 行第 ${point.x + 1} 列${top ? ` · ${top.name}` : ""}`;
              const content = actor ? (
                <span
                  className={`actor-icon figure-${string(actor.props, "figure")}`}
                  title={actor.name}
                >
                  <NodeIcon type="actor" props={actor.props} size={21} />
                </span>
              ) : tile ? (
                <span className="tile-mark" />
              ) : null;
              if (!select)
                return (
                  <div key={index} className={traits} aria-label={label}>
                    {content}
                  </div>
                );
              return (
                <button
                  key={index}
                  type="button"
                  className={traits}
                  aria-label={label}
                  aria-pressed={chosen}
                  title={top?.name ?? label}
                  draggable={!!top}
                  onClick={() => select(top?.id ?? node.id)}
                  onDragStart={(event) =>
                    top && startDrag(event.dataTransfer, { id: top.id })
                  }
                  onDragOver={(event) => {
                    if (!isNodeDrag(event.dataTransfer)) return;
                    event.preventDefault();
                    setOver(index);
                  }}
                  onDragLeave={() =>
                    setOver((current) => (current === index ? null : current))
                  }
                  onDrop={(event) => {
                    event.preventDefault();
                    setOver(null);
                    const item = readDrag(event.dataTransfer);
                    if (item) drop?.(item, point);
                  }}
                >
                  {content}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const placedTypes = ["tile", "actor"];

export const gridEditor: ComponentEditor = {
  View: GridEditor,
  summary: ({ props }) =>
    `格子 · ${number(props, "width")} × ${number(props, "height")}`,
  hint: "拖入组件后可在右侧调整属性，或为节点配置规则。",
  previewValues(run, values) {
    return Object.fromEntries(
      Object.entries(values).map(([id, props]) => {
        const attribute = run.scene.attributes.find(
          ({ id }) => id === props.hideAtMinimum,
        );
        const hidden =
          attribute && run.state.numbers[id]?.[attribute.id] === attribute.min;
        return [id, hidden ? { ...props, visible: false } : props];
      }),
    );
  },
  placement: {
    supports: (_view, _parent, type) => placedTypes.includes(type),
    resolve(view, { x, y }) {
      if (typeof x !== "number" || typeof y !== "number") return;
      if (
        Number.isInteger(x) &&
        Number.isInteger(y) &&
        inGrid(view, { x, y })
      ) {
        return { x, y };
      }
    },
  },
  numberField(view, node, field) {
    if (
      node.id === view.id &&
      (field.key === "width" || field.key === "height")
    ) {
      const axis = field.key === "width" ? "x" : "y";
      return {
        min: Math.max(
          field.min,
          ...descendants(node).map(({ props }) => number(props, axis) + 1),
        ),
      };
    }
    if (
      placedTypes.includes(node.type) &&
      (field.key === "x" || field.key === "y")
    ) {
      return {
        max: number(view.props, field.key === "x" ? "width" : "height") - 1,
        offset: 1,
      };
    }
  },
};
