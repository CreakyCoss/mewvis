import { Plus, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { PartDefinition } from "../../core/behaviors/contracts";
import type { BehaviorRegistry } from "../../core/behaviors/registry";
import { part } from "../../core/behaviors/resolve";
import type {
  Scene,
  SceneNode,
  BehaviorInstance,
  Field,
  RulePart,
} from "../../core/scene/model";
import type { RulePresetOption } from "../types";
import { PropertyFields } from "./PropertyFields";
import { RulePicker } from "./RulePicker";

function PartEditor({
  label,
  scene,
  node,
  nodeFields,
  registry,
  value,
  update,
}: {
  label: string;
  scene: Scene;
  node: SceneNode;
  nodeFields: readonly Field[];
  registry: Readonly<Record<string, PartDefinition>>;
  value: RulePart;
  update(next: RulePart): void;
}) {
  const definition = registry[value.type];
  return (
    <div className="rule-part">
      <label className="field">
        {label}
        <select
          aria-label={label}
          value={value.type}
          onChange={(event) => update(part(event.target.value, registry))}
        >
          {!definition && (
            <option value={value.type} disabled>
              不可用的能力
            </option>
          )}
          {Object.entries(registry).map(([id, { label }]) => (
            <option key={id} value={id}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {definition && (
        <PropertyFields
          node={node}
          nodeFields={nodeFields}
          scene={scene}
          fields={definition.fields}
          values={value.props}
          update={(key, next) =>
            update({ ...value, props: { ...value.props, [key]: next } })
          }
        />
      )}
    </div>
  );
}

export function RulesPanel({
  scene,
  node,
  nodeFields = [],
  change,
  registry,
  rulePresets = [],
}: {
  scene: Scene;
  node: SceneNode;
  nodeFields?: readonly Field[];
  change(edit: (draft: SceneNode) => void): void;
  registry: BehaviorRegistry;
  rulePresets?: readonly RulePresetOption[];
}) {
  const { events, conditions, actions } = registry;
  const defaultCondition = conditions.number ?? Object.values(conditions).at(0);
  const panel = useRef<HTMLElement>(null);
  const [lastAdded, setLastAdded] = useState("");

  useEffect(() => {
    if (!lastAdded) return;
    panel.current
      ?.querySelector<HTMLElement>(`[data-rule-id="${CSS.escape(lastAdded)}"]`)
      ?.focus();
  }, [lastAdded]);
  function editRule(id: string, edit: (draft: BehaviorInstance) => void) {
    change((draft) => {
      const rule = draft.behaviors.find((item) => item.id === id);
      if (rule) edit(rule);
    });
  }

  return (
    <section ref={panel} className="behavior-section" aria-label="行为规则">
      <RulePicker
        scene={scene}
        node={node}
        nodeFields={nodeFields}
        registry={registry}
        rulePresets={rulePresets}
        add={(rule) => {
          change((draft) => {
            draft.behaviors.push(rule);
          });
          setLastAdded(rule.id);
        }}
      />
      {node.behaviors.map((rule, index) => (
        <section
          className="behavior-card"
          key={rule.id}
          data-rule-id={rule.id}
          tabIndex={-1}
          aria-label={`规则 ${index + 1}`}
        >
          <header>
            <h4>规则 {index + 1}</h4>
            <button
              type="button"
              className="icon-button"
              aria-label={`删除规则 ${index + 1}`}
              title="删除规则"
              onClick={() =>
                change((draft) => {
                  draft.behaviors = draft.behaviors.filter(
                    ({ id }) => id !== rule.id,
                  );
                })
              }
            >
              <Trash2 size={14} />
            </button>
          </header>
          <PartEditor
            label="触发事件"
            scene={scene}
            node={node}
            nodeFields={nodeFields}
            registry={events}
            value={rule.event}
            update={(event) =>
              editRule(rule.id, (draft) => {
                draft.event = event;
              })
            }
          />
          {rule.conditions.map((condition, at) => (
            <div className="rule-condition" key={at}>
              <PartEditor
                label={`条件 ${at + 1}`}
                scene={scene}
                node={node}
                nodeFields={nodeFields}
                registry={conditions}
                value={condition}
                update={(next) =>
                  editRule(rule.id, (draft) => {
                    draft.conditions[at] = next;
                  })
                }
              />
              <button
                type="button"
                className="icon-button"
                aria-label={`删除条件 ${at + 1}`}
                title="删除条件"
                onClick={() =>
                  editRule(rule.id, (draft) => {
                    draft.conditions.splice(at, 1);
                  })
                }
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {defaultCondition && (
            <button
              type="button"
              className="button add-condition"
              onClick={() =>
                editRule(rule.id, (draft) => {
                  draft.conditions.push(part(defaultCondition.id, conditions));
                })
              }
            >
              <Plus size={14} /> 添加条件
            </button>
          )}
          <PartEditor
            label="执行动作"
            scene={scene}
            node={node}
            nodeFields={nodeFields}
            registry={actions}
            value={rule.action}
            update={(action) =>
              editRule(rule.id, (draft) => {
                draft.action = action;
              })
            }
          />
        </section>
      ))}
      {!node.behaviors.length && (
        <p className="plain-hint">当前节点没有规则。</p>
      )}
    </section>
  );
}
