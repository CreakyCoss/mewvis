import { ensure } from "../../extension";
import {
  isObject,
  type EntityId,
  type Fields,
  type Game,
  type Part,
  type Run,
  type RuntimeEvent,
  type SceneState,
  type Task,
} from "../../protocol";
export type Pending = { event: RuntimeEvent; token?: number };
export function schedule(
  run: Run,
  state: SceneState,
  game: Game,
  a: Fields,
  subject: EntityId | undefined,
  cancel: boolean,
) {
  const owner = a.scope === "game" ? run : state;
  const key = String(a.key);
  const index = owner.tasks.findIndex(
    (t) => t.subject === subject && t.key === key,
  );
  if (index >= 0) {
    if (!cancel && a.policy === "keep") return;
    owner.tasks.splice(index, 1);
  }
  if (cancel) return;
  const trigger = a.trigger;
  ensure(isObject(trigger), "缺少任务触发条件");
  const task: Task = {
    key,
    subject,
    sequence: run.nextSequence++,
    remaining: a.times as number | "forever",
  };
  if (trigger.type === "ticks") {
    ensure(game.clock, "未设置逻辑时钟");
    task.due = owner.tick + Number(trigger.after);
    ensure(Number.isSafeInteger(task.due), "任务到期时间越界");
    if (trigger.interval) task.interval = Number(trigger.interval);
  } else task.on = trigger.on as Part;
  owner.tasks.push(task);
}
export function pending(task: Task, game: boolean): Pending {
  const domain = game ? "game" : "scene";
  return {
    token: task.sequence,
    event: {
      type: "core.timer",
      domain,
      target: task.subject,
      data: { key: task.key, scope: domain },
    },
  };
}
export function due(owner: Run | SceneState, game: boolean) {
  ++owner.tick;
  ensure(Number.isSafeInteger(owner.tick), "逻辑时间越界");
  return owner.tasks
    .filter((t) => t.due !== undefined && t.due <= owner.tick)
    .sort((a, b) => a.due! - b.due! || a.sequence - b.sequence)
    .map((t) => pending(t, game));
}
export function consume(owner: Run | SceneState, token: number) {
  const i = owner.tasks.findIndex((t) => t.sequence === token);
  if (i < 0) return false;
  const task = owner.tasks[i];
  if (task.remaining !== "forever" && --task.remaining === 0)
    owner.tasks.splice(i, 1);
  else if (task.due !== undefined) {
    task.due += task.interval!;
    ensure(Number.isSafeInteger(task.due), "任务到期时间越界");
  }
  return true;
}
