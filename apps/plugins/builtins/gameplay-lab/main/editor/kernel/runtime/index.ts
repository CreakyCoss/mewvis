import { ensure } from "../../extension";
import {
  equal,
  freeze,
  identity,
  type CompiledGame,
  type Command,
  type CommandKey,
  type Options,
  type PlayerInput,
  type Projection,
  type Run,
  type StepResult,
  type Trace,
} from "../../protocol";
import { Problem, problemOf, requireValue } from "../document";
import type { Registry } from "../registry";
import { active, emptyRun, stamp } from "./state";
import { Transaction, commandEvent, type Listener } from "./transaction";

function commandKey(item: Listener): CommandKey {
  return {
    ruleId: item.rule.id,
    owner: identity(item.self!.id),
    ...(item.prototypeId ? { prototypeId: item.prototypeId } : {}),
  };
}
function handle(t: Transaction, input: PlayerInput) {
  const current = stamp(t.run);
  if (
    t.run.result ||
    !Object.entries(current).every(
      ([k, v]) => input[k as keyof typeof current] === v,
    )
  )
    throw new Problem("STALE_INPUT", "操作已过期，请重新选择");
  ensure(
    input.args && Object.keys(input.args).length === 0,
    "命令不接受自定义参数",
  );
  const item = requireValue(
    t.listeners("core.command").find((x) =>
      equal(commandKey(x), {
        ruleId: input.ruleId,
        owner: input.owner,
        ...(input.prototypeId ? { prototypeId: input.prototypeId } : {}),
      }),
    ),
    "找不到该玩家操作",
  );
  const event = commandEvent(item.self!.id);
  ensure(
    t.visible(item.self!) && t.active(item, event),
    "当前无法使用这个操作",
  );
  return { item, event };
}

export function runtime(registry: Registry) {
  const snapshots = new WeakMap<Run, CompiledGame>();
  function check(compiled: CompiledGame, run: Run) {
    ensure(snapshots.get(run) === compiled, "运行快照与编译计划不匹配");
  }
  function publish(compiled: CompiledGame, run: Run) {
    snapshots.set(run, compiled);
    return freeze(run);
  }
  function start(
    compiled: CompiledGame,
    { runId, seed }: { runId: string; seed: number },
  ): StepResult {
    const run = emptyRun(compiled.game, runId, seed);
    const tx = new Transaction(registry, compiled, run, "start");
    tx.enter(run.sceneId, false);
    tx.drain();
    return {
      ok: true,
      run: publish(compiled, run),
      completed: 1,
      records: [tx.trace],
    };
  }
  function fork(
    compiled: CompiledGame,
    checkpoint: Run,
    { runId }: { runId: string },
  ) {
    check(compiled, checkpoint);
    ensure(!!runId && runId !== checkpoint.runId, "请使用新的分支身份");
    return publish(compiled, { ...checkpoint, runId });
  }
  function query(compiled: CompiledGame, run: Run): Projection {
    check(compiled, run);
    const s = active(run),
      scene = compiled.game.scenes.find((x) => x.id === s.id)!;
    const tx = new Transaction(registry, compiled, run, "step");
    const entities = s.entities
      .filter((e) => tx.visible(e))
      .map(({ origin, ...e }) => ({
        ...e,
        capabilities: registry.get("component", e.type)?.provides ?? [],
      }));
    return freeze({
      ...stamp(run),
      entities,
      globals: run.globals,
      tick: run.tick,
      sceneTick: s.tick,
      name: scene.name,
      result: run.result,
      labels: Object.fromEntries(
        [
          ...compiled.game.globals,
          ...compiled.game.attributes,
          ...scene.attributes,
        ].map((d) => [d.id, d.label]),
      ),
    });
  }
  function commands(compiled: CompiledGame, run: Run): Command[] {
    check(compiled, run);
    if (run.result) return [];
    const tx = new Transaction(registry, compiled, run, "step");
    const result: Command[] = [];
    for (const item of tx.listeners("core.command")) {
      const self = item.self!,
        event = commandEvent(self.id);
      if (!tx.visible(self) || !tx.active(item, event)) continue;
      const ctx = tx.read({ self, event });
      const input: PlayerInput = {
        ...stamp(run),
        ...commandKey(item),
        args: {},
      };
      const command: Command = {
        input,
        label: self.name,
        manual: item.rule.select?.pick.mode === "player",
      };
      try {
        command.label = String(ctx.read(item.rule.on.args.label ?? self.name));
        if (!tx.enabled(item, event))
          command.disabled = String(
            ctx.read(item.rule.on.args.disabledReason ?? "条件未满足"),
          );
        else {
          const opts = tx.candidates(item, event);
          if (opts.candidates.length < opts.min)
            command.disabled = "可用目标不足";
          else {
            // Later actions may depend on a roll, transfer or move earlier in the transaction.
            const first = item.rule.then[0];
            if (first)
              registry.get("action", first.type)?.preflight?.(ctx, first.args);
          }
        }
      } catch (e) {
        command.disabled = problemOf(e).message;
      }
      result.push(command);
    }
    return result;
  }
  function options(
    compiled: CompiledGame,
    run: Run,
    command: PlayerInput,
  ): Options {
    check(compiled, run);
    const tx = new Transaction(registry, compiled, run, "step");
    const { item, event } = handle(tx, command);
    ensure(tx.enabled(item, event), "当前条件未满足");
    return tx.candidates(item, event);
  }
  function step(
    compiled: CompiledGame,
    previous: Run,
    input: PlayerInput,
  ): StepResult {
    try {
      check(compiled, previous);
      const run = structuredClone(previous);
      const tx = new Transaction(registry, compiled, run, "step");
      const { item, event } = handle(tx, input);
      ensure(tx.visible(item.self!), "操作已失效");
      tx.trace.events.push(event.type);
      ensure(tx.perform(item, event, input.targets), "条件未满足或目标不足");
      tx.drain();
      run.revision++;
      return {
        ok: true,
        run: publish(compiled, run),
        records: [tx.trace],
        completed: 1,
      };
    } catch (e) {
      return {
        ok: false,
        run: previous,
        records: [],
        completed: 0,
        error: problemOf(e),
      };
    }
  }
  function advance(
    compiled: CompiledGame,
    previous: Run,
    { ticks }: { ticks: number },
  ): StepResult {
    const records: Trace[] = [];
    let run = previous;
    try {
      check(compiled, run);
      ensure(compiled.game.clock, "此游戏不使用逻辑时钟");
      ensure(Number.isSafeInteger(ticks) && ticks > 0, "需要正整数刻数");
      ensure(!run.result, "本局已结束");
      for (let i = 0; i < ticks && !run.result; i++) {
        const draft = structuredClone(run),
          tx = new Transaction(registry, compiled, draft, "tick");
        tx.tick();
        draft.revision++;
        records.push(tx.trace);
        run = publish(compiled, draft);
      }
      return { ok: true, run, records, completed: records.length };
    } catch (e) {
      return {
        ok: false,
        run,
        records,
        completed: records.length,
        error: problemOf(e),
      };
    }
  }
  return { start, fork, query, commands, options, step, advance };
}
