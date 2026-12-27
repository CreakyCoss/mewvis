import { Activity, ArrowLeft, Plus } from "lucide-react";
import { useId, useState } from "react";
import type { BehaviorRegistry } from "../../core/behaviors/registry";
import { part, resolveRule } from "../../core/behaviors/resolve";
import {
  createRule,
  type BehaviorInstance,
  type Field,
  type Scene,
  type SceneNode,
  type Value,
} from "../../core/scene/model";
import { PropertyFields } from "./PropertyFields";
import type { RulePresetOption } from "../../editors/types";

interface PresetSelection {
  option: RulePresetOption;
  value?: Value;
}

type Picker = "list" | PresetSelection | null;

export function RulePicker({
  scene,
  node,
  nodeFields,
  registry,
  rulePresets,
  add,
}: {
  scene: Scene;
  node: SceneNode;
  nodeFields: readonly Field[];
  registry: BehaviorRegistry;
  rulePresets: readonly RulePresetOption[];
  add(rule: BehaviorInstance): void;
}) {
  const [picker, setPicker] = useState<Picker>(null);
  const panelId = useId();
  const defaultEvent =
    registry.events.arrived ?? Object.values(registry.events).at(0);
  const defaultAction =
    registry.actions["adjust-number"] ?? Object.values(registry.actions).at(0);
  const presets = rulePresets.filter(
    (option) =>
      option.nodeType === node.type && resolveRule(option.rule, registry),
  );
  const selection = picker === "list" ? null : picker;
  const input = selection?.option.input;
  const field =
    selection && input
      ? registry.actions[selection.option.rule.action.type]?.fields.find(
          ({ key }) => key === input.key,
        )
      : undefined;

  function addRule(rule: BehaviorInstance) {
    add(rule);
    setPicker(null);
  }

  function addPreset({ option, value }: PresetSelection) {
    const rule = createRule(option.rule);
    if (option.input && value !== undefined) {
      rule.action.props[option.input.key] = value;
      option.input.apply?.(rule, value);
    }
    addRule(rule);
  }

  return (
    <>
      <div className="behavior-heading">
        <h3>
          <Activity size={15} /> 规则
        </h3>
        <button
          type="button"
          className="icon-button"
          aria-label="添加规则"
          title="添加规则"
          aria-expanded={picker !== null}
          aria-controls={panelId}
          disabled={!defaultEvent || !defaultAction}
          onClick={() => setPicker(picker ? null : "list")}
        >
          <Plus size={16} />
        </button>
      </div>
      <section
        hidden={picker === null}
        id={panelId}
        className="rule-picker"
        aria-label="选择规则"
      >
        {picker === "list" ? (
          <>
            {defaultEvent && defaultAction && (
              <button
                type="button"
                className="button"
                onClick={() =>
                  addRule(
                    createRule({
                      event: part(defaultEvent.id, registry.events),
                      conditions: [],
                      action: part(defaultAction.id, registry.actions),
                    }),
                  )
                }
              >
                自定义规则
              </button>
            )}
            {presets.length > 0 && (
              <label className="field">
                从预设添加
                <select
                  aria-label="从预设添加"
                  value=""
                  onChange={(event) => {
                    const option = presets.find(
                      ({ rule }) => rule.id === event.target.value,
                    );
                    if (option) setPicker({ option });
                  }}
                >
                  <option value="">选择预设</option>
                  {presets.map(({ rule, label }) => (
                    <option key={rule.id} value={rule.id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </>
        ) : selection ? (
          <>
            <header className="behavior-heading">
              <h4>{selection.option.label}</h4>
              <button
                type="button"
                className="icon-button"
                aria-label="返回预设列表"
                title="返回预设列表"
                onClick={() => setPicker("list")}
              >
                <ArrowLeft size={15} />
              </button>
              <button
                type="button"
                className="button primary"
                aria-label="添加预设规则"
                onClick={() => addPreset(selection)}
              >
                添加
              </button>
            </header>
            <p className="plain-hint">{selection.option.description}</p>
            {field && (
              <PropertyFields
                fields={[{ ...field, label: input?.label ?? field.label }]}
                values={{
                  ...selection.option.rule.action.props,
                  [field.key]:
                    selection.value ??
                    selection.option.rule.action.props[field.key] ??
                    field.default,
                }}
                node={node}
                nodeFields={nodeFields}
                scene={scene}
                update={(_, value) => setPicker({ ...selection, value })}
              />
            )}
          </>
        ) : null}
      </section>
    </>
  );
}
