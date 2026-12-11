import { Trash2 } from "lucide-react";
import type { BehaviorRegistry } from "../../core/behaviors/registry";
import { NodeIcon } from "../NodeIcon";
import {
  editorForNode,
  type ComponentRegistry,
} from "../../core/components/registry";
import { containingView } from "../../core/scene/edit";
import type { NumberAttribute, Scene, SceneNode } from "../../core/scene/model";
import type { RulePresetOption } from "../../editors/types";
import { AttributesPanel } from "./AttributesPanel";
import { PropertyFields } from "./PropertyFields";
import { RulesPanel } from "./RulesPanel";

export function Inspector({
  scene,
  node,
  registry,
  behaviors,
  rulePresets,
  change,
  changeAttributes,
  remove,
}: {
  scene: Scene;
  node: SceneNode;
  registry: ComponentRegistry;
  behaviors: BehaviorRegistry;
  rulePresets?: readonly RulePresetOption[];
  change(edit: (draft: SceneNode) => void): void;
  changeAttributes(edit: (draft: NumberAttribute[]) => void): void;
  remove(): void;
}) {
  const definition = registry.components[node.type];
  const view = containingView(scene, node.id, registry);
  const editor = view && editorForNode(registry, view);
  return (
    <aside className="right-pane" aria-label="属性检查器">
      <header className="panel-heading">
        <h2>属性检查器</h2>
        {node.id !== scene.root.id && (
          <button
            type="button"
            className="icon-button"
            aria-label="删除选中节点"
            title="删除选中节点"
            onClick={remove}
          >
            <Trash2 size={15} />
          </button>
        )}
      </header>
      <div className="inspector-scroll">
        <div className="node-summary">
          <span className="summary-icon">
            <NodeIcon definition={definition} props={node.props} size={22} />
          </span>
          <div>
            <strong>{node.name || "未命名"}</strong>
            <span>{definition?.label ?? node.type}</span>
          </div>
        </div>
        <section className="inspector-fields" aria-label="节点属性">
          <label className="field">
            名称
            <input
              value={node.name}
              maxLength={80}
              onChange={(event) => {
                const name = event.target.value;
                change((draft) => {
                  draft.name = name;
                });
              }}
            />
          </label>
          <PropertyFields
            fields={definition?.fields ?? []}
            values={node.props}
            node={node}
            scene={scene}
            numberField={(field) =>
              view && editor?.numberField?.(view, node, field)
            }
            update={(key, value) =>
              change((draft) => {
                draft.props[key] = value;
              })
            }
          />
        </section>
        <AttributesPanel
          scene={scene}
          node={node}
          change={change}
          changeAttributes={changeAttributes}
        />
        <RulesPanel
          scene={scene}
          node={node}
          nodeFields={definition?.fields}
          registry={behaviors}
          rulePresets={rulePresets}
          change={change}
        />
      </div>
    </aside>
  );
}
