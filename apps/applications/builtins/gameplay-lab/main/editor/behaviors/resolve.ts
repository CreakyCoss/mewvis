import {
  defaults,
  type BehaviorInstance,
  type Field,
  type RulePart,
  type Value,
  type Values,
} from "../scene/model";
import type {
  ActionDefinition,
  ConditionDefinition,
  EventDefinition,
  PartDefinition,
} from "./contracts";
import type { BehaviorRegistry } from "./registry";

interface ResolvedPart<T extends PartDefinition> {
  definition: T;
  props: Readonly<Values>;
}

export interface ResolvedRule {
  id: string;
  event: ResolvedPart<EventDefinition>;
  conditions: ResolvedPart<ConditionDefinition>[];
  action: ResolvedPart<ActionDefinition>;
}

export function part(
  type: string,
  registry: Readonly<Record<string, PartDefinition>>,
  props: Values = {},
): RulePart {
  const definition = registry[type];
  if (!definition) throw new Error(`未登记的行为能力：${type}`);
  return { type, props: { ...defaults(definition.fields), ...props } };
}

function accepts(field: Field, value: Value) {
  if (field.type === "number") {
    return (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= field.min &&
      value <= field.max
    );
  }
  if (field.type === "select") {
    return typeof value === "string" && Object.hasOwn(field.options, value);
  }
  return typeof value === "string";
}

function resolvePart<T extends PartDefinition>(
  value: RulePart,
  registry: Readonly<Record<string, T>>,
): ResolvedPart<T> | undefined {
  const definition = registry[value.type];
  if (!definition) return;
  const props: Values = {};
  for (const field of definition.fields) {
    const candidate = value.props[field.key] ?? field.default;
    if (!accepts(field, candidate)) return;
    props[field.key] = candidate;
  }
  return { definition, props: Object.freeze(props) };
}

export function resolveRule(
  rule: BehaviorInstance,
  registry: BehaviorRegistry,
): ResolvedRule | undefined {
  const event = resolvePart(rule.event, registry.events);
  const action = resolvePart(rule.action, registry.actions);
  if (!event || !action) return;

  const conditions: ResolvedRule["conditions"] = [];
  for (const condition of rule.conditions) {
    const resolved = resolvePart(condition, registry.conditions);
    if (!resolved) return;
    conditions.push(resolved);
  }
  return { id: rule.id, event, conditions, action };
}
