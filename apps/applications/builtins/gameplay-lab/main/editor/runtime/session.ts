import { behaviors } from "../behaviors";
import type { BehaviorContext, Control } from "../behaviors/contracts";
import {
  descendants,
  findNode,
  type Scene,
  type SceneNode,
  type Values,
} from "../scene/model";

export interface Run {
  scene: Scene;
  values: Record<string, Values>;
  message: string;
}

export interface Action extends Control {
  nodeId: string;
  behavior: string;
}

function context(run: Run, node: SceneNode, props: Values): BehaviorContext {
  return {
    scene: run.scene,
    node,
    props,
    values: ({ id }) => run.values[id],
    report(message) {
      run.message = message;
    },
  };
}

export function createRun(scene: Scene): Run {
  const snapshot = structuredClone(scene);
  const nodes = descendants(snapshot.root);
  const run: Run = {
    scene: snapshot,
    values: Object.fromEntries(
      nodes.map(({ id, props }) => [id, { ...props }]),
    ),
    message: "试玩已开始。",
  };
  for (const node of nodes) {
    for (const { type, props } of node.behaviors) {
      behaviors[type].initialize?.(context(run, node, props));
    }
  }
  return run;
}

export function controls(run: Run, view: SceneNode): Action[] {
  return descendants(view).flatMap((node) =>
    node.behaviors.flatMap(({ type, props }) =>
      (behaviors[type].controls?.(context(run, node, props)) ?? []).map(
        (action) => ({
          ...action,
          nodeId: node.id,
          behavior: type,
        }),
      ),
    ),
  );
}

export function runAction(run: Run, action: Action, random = Math.random) {
  const node = findNode(run.scene, action.nodeId);
  const attachment = node?.behaviors.find(
    ({ type }) => type === action.behavior,
  );
  if (!node || !attachment) return run;
  const behavior = behaviors[attachment.type];
  const actions = behavior.controls?.(context(run, node, attachment.props));
  if (!actions?.some(({ id, disabled }) => id === action.id && !disabled))
    return run;

  const next = { ...run, values: structuredClone(run.values) };
  const moved = behavior.act?.(
    context(next, node, attachment.props),
    action.id,
    random,
  );
  if (moved) {
    for (const other of descendants(next.scene.root)) {
      for (const { type, props } of other.behaviors) {
        behaviors[type].afterMove?.(context(next, other, props), moved);
      }
    }
  }
  return next;
}
