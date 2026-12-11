import { GripVertical, Plus } from "lucide-react";
import { NodeIcon } from "../NodeIcon";
import type { ComponentRegistry } from "../../core/components/registry";
import { containingView, parentFor, placementFor } from "../../core/scene/edit";
import type { Scene, SceneNode } from "../../core/scene/model";
import { startDrag } from "./drag";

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
  registry: ComponentRegistry;
  add(type: string): void;
}) {
  const visible = Object.values(registry.components).flatMap((definition) => {
    if (!definition) return [];
    const { type } = definition;
    const parent = parentFor(scene, selected, type, registry);
    if (!parent) return [];
    const placementView = containingView(scene, parent.id, registry);
    const draggable = !!(
      view?.id === placementView?.id &&
      view &&
      placementFor(registry, view, parent, type)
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
