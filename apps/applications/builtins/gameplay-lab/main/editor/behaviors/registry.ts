import type {
  ActionDefinition,
  BehaviorItem,
  ConditionDefinition,
  EventDefinition,
  PartDefinition,
} from "./contracts";

export interface BehaviorRegistry {
  readonly events: Readonly<Record<string, EventDefinition>>;
  readonly conditions: Readonly<Record<string, ConditionDefinition>>;
  readonly actions: Readonly<Record<string, ActionDefinition>>;
}

export function createRegistry(
  items: readonly BehaviorItem[],
): BehaviorRegistry {
  const events: Record<string, EventDefinition> = Object.create(null);
  const conditions: Record<string, ConditionDefinition> = Object.create(null);
  const actions: Record<string, ActionDefinition> = Object.create(null);

  function register<T extends PartDefinition>(
    items: Record<string, T>,
    item: T,
  ) {
    if (!item.id || Object.hasOwn(items, item.id)) {
      throw new Error(`行为能力标识重复或为空：${item.id}`);
    }
    items[item.id] = item;
  }

  for (const item of items) {
    switch (item.kind) {
      case "event":
        register(events, item);
        break;
      case "condition":
        register(conditions, item);
        break;
      case "action":
        register(actions, item);
        break;
    }
  }

  return {
    events: Object.freeze(events),
    conditions: Object.freeze(conditions),
    actions: Object.freeze(actions),
  };
}
