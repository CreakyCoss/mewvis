import { behaviorRegistry } from "../behaviors";
import type { RuleContext, RuntimeEvent } from "../behaviors/contracts";
import type { BehaviorRegistry } from "../behaviors/registry";
import { resolveRule, type ResolvedRule } from "../behaviors/resolve";
import {
  descendants,
  findNode,
  type Scene,
  type SceneNode,
  type Values,
} from "../scene/model";
import {
  actionContext,
  createState,
  readContext,
  type RuntimeState,
} from "./context";

export interface Run {
  scene: Scene;
  state: RuntimeState;
  rules: ReadonlyMap<string, readonly ResolvedRule[]>;
  message: string;
}

export interface Control {
  id: string;
  nodeId: string;
  label: string;
  disabled: boolean;
}

export function createRun(
  scene: Scene,
  registry: BehaviorRegistry = behaviorRegistry,
): Run {
  const snapshot = structuredClone(scene);
  const rules = new Map<string, ResolvedRule[]>();
  let invalid = 0;

  for (const node of descendants(snapshot.root)) {
    const resolved: ResolvedRule[] = [];
    for (const definition of node.behaviors) {
      const rule = resolveRule(definition, registry);
      if (rule) resolved.push(rule);
      else invalid++;
    }
    if (resolved.length) rules.set(node.id, resolved);
  }
  return {
    scene: snapshot,
    state: createState(snapshot),
    rules,
    message: invalid
      ? `试玩已开始，已跳过 ${invalid} 条配置无效的规则。`
      : "试玩已开始。",
  };
}

function ready(ctx: RuleContext, rule: ResolvedRule) {
  return (
    rule.conditions.every(({ definition, props }) =>
      definition.test(ctx, props),
    ) && rule.action.definition.ready(ctx, rule.action.props)
  );
}

function controlFor(node: SceneNode, rule: ResolvedRule) {
  const { definition, props } = rule.event;
  const control = definition.control?.(node, props);
  if (!control) return;
  return {
    label: control.label,
    event: {
      ...control.event,
      recipient: { nodeId: node.id, ruleId: rule.id },
    },
  };
}

export function controls(
  run: Run,
  view: SceneNode,
  current?: SceneNode,
): Control[] {
  const nodes = current ? [view, ...descendants(current)] : descendants(view);
  return nodes.flatMap((node) =>
    (run.rules.get(node.id) ?? []).flatMap((rule) => {
      const control = controlFor(node, rule);
      if (!control) return [];
      const ctx = readContext(run.scene, run.state, node, control.event);
      return [
        {
          id: rule.id,
          nodeId: node.id,
          label: control.label,
          disabled:
            !rule.event.definition.matches(ctx, rule.event.props) ||
            !ready(ctx, rule),
        },
      ];
    }),
  );
}

export function dispatch(
  run: Run,
  input: RuntimeEvent,
  random = Math.random,
): Run {
  const next = { ...run, state: structuredClone(run.state) };
  const pending: RuntimeEvent[] = [input];
  const nodes = descendants(run.scene.root);
  let executed = false;

  for (let i = 0; i < pending.length; i++) {
    if (i === 128)
      return { ...run, message: "规则触发次数超限，本次操作已取消。" };

    const event = pending[i];
    for (const node of nodes) {
      if (event.recipient && event.recipient.nodeId !== node.id) continue;

      const ctx = readContext(next.scene, next.state, node, event);
      for (const rule of next.rules.get(node.id) ?? []) {
        if (event.recipient && event.recipient.ruleId !== rule.id) continue;
        if (
          !rule.event.definition.matches(ctx, rule.event.props) ||
          !ready(ctx, rule)
        )
          continue;

        const action = actionContext(
          ctx,
          next.state,
          random,
          (emitted) => pending.push(emitted),
          (message) => {
            next.message = message;
          },
        );
        rule.action.definition.execute(action, rule.action.props);
        executed = true;
      }
    }
  }
  return executed ? next : run;
}

export function runAction(run: Run, control: Control, random = Math.random) {
  const node = findNode(run.scene, control.nodeId);
  const rule = run.rules
    .get(control.nodeId)
    ?.find(({ id }) => id === control.id);
  const input = node && rule && controlFor(node, rule);
  return input ? dispatch(run, input.event, random) : run;
}

export function selectedChild(run: Run, container: SceneNode) {
  const id = run.state.selectedChildren[container.id] ?? container.props.entry;
  return (
    container.children.find((child) => child.id === id) ?? container.children[0]
  );
}

export function numberDisplays(run: Run, node: SceneNode) {
  return run.scene.attributes.flatMap(({ id, label }) => {
    const value = run.state.numbers[node.id][id];
    return typeof value === "number" ? [{ id, label, value }] : [];
  });
}

export function canvasValues(
  run: Run,
  view: SceneNode,
): Record<string, Values> {
  return Object.fromEntries(
    descendants(view).map((node) => {
      const attribute = run.scene.attributes.find(
        ({ id }) => id === node.props.hideAtMinimum,
      );
      const value = attribute && run.state.numbers[node.id]?.[attribute.id];
      return [
        node.id,
        {
          ...node.props,
          ...run.state.positions[node.id],
          visible: !attribute || value !== attribute.min,
        },
      ];
    }),
  );
}
