import { GripVertical, Plus } from "lucide-react";
import { startDrag } from "../canvases/drag";
import { components } from "../components/catalog";
import { NodeIcon } from "../components/NodeIcon";
import { parentFor } from "../scene/edit";
import type { Scene } from "../scene/model";

export function Palette({
  scene,
  selected,
  add,
}: {
  scene: Scene;
  selected: string;
  add(type: string): void;
}) {
  const visible = Object.entries(components).filter(([type]) =>
    parentFor(scene, selected, type),
  );
  return (
    <section className="palette">
      <header className="panel-heading">
        <h2>组件库</h2>
        <span>{visible.length}</span>
      </header>
      <div className="palette-list">
        {visible.map(([type, { label, description, placement }]) => (
          <button
            type="button"
            className="palette-item"
            key={type}
            aria-label={`添加${label}`}
            title={description}
            draggable={!!placement}
            onClick={() => add(type)}
            onDragStart={(event) => startDrag(event.dataTransfer, { type })}
          >
            <span className="palette-icon">
              <NodeIcon type={type} />
            </span>
            <span>{label}</span>
            {placement ? (
              <GripVertical size={13} aria-hidden="true" />
            ) : (
              <Plus size={13} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <p className="palette-help">拖入画布，或点击添加到当前节点。</p>
    </section>
  );
}
