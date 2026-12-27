import type {
  ActionContext,
  RuleContext,
  RunResult,
  RuntimeEvent,
} from "../behaviors/contracts";
import {
  descendants,
  findNode,
  position,
  type Point,
  type Scene,
  type SceneNode,
} from "../scene/model";

export interface RuntimeState {
  positions: Record<string, Point>;
  progress: Record<string, { id: string; index: number }>;
  numbers: Record<string, Record<string, number>>;
  selectedChildren: Record<string, string>;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export function createState(scene: Scene): RuntimeState {
  return {
    positions: {},
    progress: {},
    numbers: Object.fromEntries(
      descendants(scene.root).map((node) => [
        node.id,
        Object.fromEntries(
          scene.attributes.flatMap(({ id, min, max }) =>
            Object.hasOwn(node.attributes, id)
              ? [[id, clamp(node.attributes[id], min, max)]]
              : [],
          ),
        ),
      ]),
    ),
    selectedChildren: {},
  };
}

export function readContext(
  scene: Scene,
  state: RuntimeState,
  owner: SceneNode,
  event: RuntimeEvent,
): RuleContext {
  return {
    scene,
    owner,
    event,
    readNumber(nodeId, attributeId) {
      const value = state.numbers[nodeId]?.[attributeId];
      const attribute = scene.attributes.find(({ id }) => id === attributeId);
      if (typeof value !== "number" || !attribute) return;
      return {
        value,
        label: attribute.label,
        min: attribute.min,
        max: attribute.max,
      };
    },
    readPosition(nodeId) {
      const current = state.positions[nodeId];
      if (current) return { ...current };
      const node = findNode(scene, nodeId);
      if (node) return position(node.props);
    },
    routeIndex(nodeId, routeId) {
      const route = state.progress[nodeId];
      return route?.id === routeId ? route.index : undefined;
    },
  };
}

export function actionContext(
  ctx: RuleContext,
  state: RuntimeState,
  random: () => number,
  emit: ActionContext["emit"],
  report: ActionContext["report"],
  finish: (result: RunResult) => void,
): ActionContext {
  return {
    ...ctx,
    writeNumber(nodeId, attributeId, value) {
      const current = ctx.readNumber(nodeId, attributeId);
      if (!current || !Number.isSafeInteger(value)) return;

      const next = clamp(value, current.min, current.max);
      state.numbers[nodeId][attributeId] = next;
      return next;
    },
    move(nodeId, to, route) {
      if (!findNode(ctx.scene, nodeId)) return;
      state.positions[nodeId] = { ...to };
      if (route) state.progress[nodeId] = { ...route };
      else delete state.progress[nodeId];
    },
    selectChild(containerId, childId) {
      const container = findNode(ctx.scene, containerId);
      if (!container?.children.some(({ id }) => id === childId)) return false;
      state.selectedChildren[containerId] = childId;
      return true;
    },
    randomInteger: (min, max) =>
      min === max ? min : min + Math.floor(random() * (max - min + 1)),
    emit,
    report,
    finish,
  };
}
