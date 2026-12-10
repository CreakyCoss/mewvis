import { GripVertical, Plus } from "lucide-react";
import { startDrag } from "../canvases/drag";
import { placementFor, type CanvasRegistry } from "../canvases/registry";
import { components } from "../components/catalog";
import { NodeIcon } from "../components/NodeIcon";
import { containingView, parentFor } from "../scene/edit";
import type { Scene, SceneNode } from "../scene/model";

export function Palette({
  scene,
  selected,
  view,
  registry,
  add,
}: {
  scene: Scene;
  selected: string;
  view?: SceneNode;
  registry: CanvasRegistry;
  add(type: string): void;
}) {
  const visible = Object.entries(components).flatMap(([type, definition]) => {
    const parent = parentFor(scene, selected, type);
    if (!parent) return [];
    const placementView = containingView(scene, parent.id, registry);
    const draggable = !!(
      view?.id === placementView?.id &&
      view &&
      placementFor(registry, view, type)
    );
    return [{ type, definition, draggable }];
  });
  return (
    <section className="palette">
      <header className="panel-heading">
        <h2>组件库</h2>
        <span>{visible.length}</span>
      </header>
      <div className="palette-list">
        {visible.map(
          ({ type, definition: { label, description }, draggable }) => (
            <button
              type="button"
              className="palette-item"
              key={type}
              aria-label={`添加${label}`}
              title={description}
              draggable={draggable}
              onClick={() => add(type)}
              onDragStart={(event) => startDrag(event.dataTransfer, { type })}
            >
              <span className="palette-icon">
                <NodeIcon type={type} />
              </span>
              <span>{label}</span>
              {draggable ? (
                <GripVertical size={13} aria-hidden="true" />
              ) : (
                <Plus size={13} aria-hidden="true" />
              )}
            </button>
          ),
        )}
      </div>
      <p className="palette-help">拖入画布，或点击添加到当前节点。</p>
    </section>
  );
}
