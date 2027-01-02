import {
  equal,
  freeze,
  type Command,
  type Editor,
  type Options,
  type PlayerInput,
  type Projection,
  type Run,
  type StepResult,
  type Trace,
} from "../../editor";
import type { Content } from "../projects/project";

export type Recorded = {
  before: Run;
  after: Run;
  input?: PlayerInput;
  label: string;
  ticks: number;
  candidates?: Options;
  records: Trace[];
  messages: string[];
};
export type RunView = {
  projection: Projection;
  commands: Command[];
  reports: string[];
  paused: boolean;
  speed: number;
  steps: number;
  canRewind: boolean;
  auto: boolean;
  fault?: string;
  latest?: Recorded;
};
type Reply = {
  status: "played" | "blocked" | "stale";
  reason?: string;
  revision: number;
};
const uid = () => crypto.randomUUID();
function randomSeed() {
  return crypto.getRandomValues(new Uint32Array(1))[0];
}

function withoutLayout(game: Content["game"]) {
  const { authoring, scenes, ...logic } = game;
  return { ...logic, scenes: scenes.map(({ authoring, ...scene }) => scene) };
}
export function samePlaySource(a: Content, b: Content) {
  return (
    (a.game === b.game ||
      equal(withoutLayout(a.game), withoutLayout(b.game))) &&
    a.assets.length === b.assets.length &&
    a.assets.every((asset) =>
      b.assets.some(
        (other) =>
          other.id === asset.id &&
          other.blob === asset.blob &&
          asset.type === other.type,
      ),
    )
  );
}
export function createRunSession(
  editor: Editor,
  content: Content,
  seed = randomSeed(),
) {
  const plan = editor.compile(content.game),
    listeners = new Set<() => void>();
  const source = Object.freeze({
    name: content.name,
    game: plan.game,
    assets: Object.freeze(content.assets.map((a) => Object.freeze({ ...a }))),
  });
  const initial = editor.start(plan, { runId: uid(), seed });
  let run = initial.run,
    paused = false,
    speed = 1,
    closed = false,
    fault: string | undefined;
  const log: Recorded[] = [];
  let steps = 0;
  let view: RunView,
    previousTime: number | undefined,
    remaining = 0;
  let automation: { input: PlayerInput; elapsed: number } | undefined;
  function refresh() {
    const reports =
      log.at(-1)?.messages ?? initial.records.flatMap((t) => t.reports);
    view = {
      projection: editor.query(plan, run),
      commands: freeze(editor.commands(plan, run)),
      reports,
      paused,
      speed,
      steps,
      canRewind: log.length > 0,
      auto: !!automation,
      fault,
      latest: log.at(-1),
    };
    listeners.forEach((f) => f());
  }
  const options = (input: PlayerInput, snapshot = run) =>
    editor.options(plan, snapshot, input);
  function apply(
    result: StepResult,
    input?: PlayerInput,
    label = "推进时间",
    candidates?: Options,
    separate = false,
  ): Reply {
    if (result.completed) {
      if (input) steps++;
      const previous = log.at(-1);
      // Coalesce adjacent ticks, keeping each effect and draw in logical order.
      const meaningful = result.records.filter(
        (t) =>
          t.kind !== "tick" ||
          t.events.some((e) => e !== "core.settled") ||
          t.changes.length ||
          t.draws.length ||
          t.reports.length,
      );
      const latest = meaningful.flatMap((t) => t.reports);
      const messages = input || latest.length ? latest : view.reports;
      const limit =
        !previous?.records.length && !meaningful.length
          ? 2048
          : Math.min(120, plan.game.clock?.ticksPerSecond ?? 1);
      if (
        !separate &&
        !input &&
        !result.run.result &&
        previous &&
        !previous.input &&
        previous.ticks + result.completed <= limit
      ) {
        previous.ticks += result.completed;
        previous.after = result.run;
        previous.messages = messages;
        previous.records = previous.records.concat(meaningful);
      } else
        log.push({
          before: run,
          after: result.run,
          records: meaningful,
          messages,
          ticks: input ? 0 : result.completed,
          input,
          label,
          candidates,
        });
      run = result.run;
    }
    if (!result.ok) {
      fault = result.error?.message ?? "操作未完成";
      automation = undefined;
      if (!input) paused = true;
    } else fault = undefined;
    if (run.result) automation = undefined;
    refresh();
    return {
      status: result.ok
        ? "played"
        : result.error?.code === "STALE_INPUT"
          ? "stale"
          : "blocked",
      reason: fault,
      revision: run.revision,
    };
  }
  function send(input: PlayerInput): Reply {
    if (
      closed ||
      input.runId !== run.runId ||
      input.revision !== run.revision ||
      input.sceneId !== run.sceneId ||
      input.generation !== view.projection.generation
    )
      return {
        status: "stale",
        reason: "操作已过期，请重新选择。",
        revision: run.revision,
      };
    const { targets, ...requested } = input;
    const command = view.commands.find((c) => equal(c.input, requested));
    if (!command || command.disabled || paused)
      return {
        status: "blocked",
        reason: paused ? "游戏已暂停" : (command?.disabled ?? "操作不可用"),
        revision: run.revision,
      };
    const candidates = options(command.input);
    return apply(
      editor.step(plan, run, input),
      freeze(structuredClone(input)),
      command.label,
      candidates,
    );
  }
  function advance(ticks: number, separate = false) {
    if (closed || paused || run.result) return 0;
    const result = editor.advance(plan, run, { ticks });
    apply(result, undefined, undefined, undefined, separate);
    return result.completed;
  }
  function rewind() {
    if (!log.length || closed) return;
    let i = log.length - 1;
    while (i > 0 && !log[i].input) i--;
    const before = log[i].before;
    if (log[i].input) steps--;
    log.splice(i);
    run = editor.fork(plan, before, { runId: uid() });
    previousTime = undefined;
    remaining = 0;
    automation = undefined;
    fault = undefined;
    refresh();
  }
  function pause(value = true) {
    if (closed) return;
    paused = value;
    previousTime = undefined;
    if (paused) automation = undefined;
    refresh();
  }
  // Called by the app's active-page clock, never by a component registration.
  function frame(now: number) {
    if (paused || run.result || closed || !Number.isFinite(now)) return;
    const delta =
      previousTime === undefined ? 0 : Math.max(0, now - previousTime) * speed;
    previousTime = now;
    if (plan.game.clock) {
      remaining += (delta * plan.game.clock.ticksPerSecond) / 1000;
      const ticks = Math.min(120, Math.floor(remaining));
      if (ticks) {
        remaining -= ticks;
        advance(ticks);
      }
    }
    if (automation) {
      automation.elapsed += delta;
      if (automation.elapsed >= 800) {
        const { ruleId, owner, prototypeId, sceneId, generation } =
          automation.input;
        const available = view.commands.filter((c) => !c.disabled);
        const cmd = available[0];
        if (
          available.length !== 1 ||
          cmd.manual ||
          cmd.input.ruleId !== ruleId ||
          cmd.input.sceneId !== sceneId ||
          cmd.input.generation !== generation ||
          cmd.input.prototypeId !== prototypeId ||
          !equal(owner, cmd.input.owner)
        ) {
          automation = undefined;
          refresh();
          return;
        }
        automation.elapsed = 0;
        send(cmd.input);
      }
    }
  }
  refresh();
  return {
    source,
    seed,
    initial,
    plan,
    read: () => view,
    current: () => run,
    history: (): readonly Recorded[] => log,
    subscribe(fn: () => void) {
      listeners.add(fn);
      return () => {
        listeners.delete(fn);
      };
    },
    send,
    options,
    advance,
    rewind,
    pause,
    frame,
    resetFrame() {
      previousTime = undefined;
    },
    // A replay entry can contain many ticks. Reject the entire entry when a
    // draw or target diverges, including ticks merged with an idle checkpoint.
    checkpoint() {
      const prior = run,
        priorSteps = steps,
        size = log.length,
        last = size ? { ...log[size - 1] } : undefined;
      return () => {
        if (closed) return;
        steps = priorSteps;
        log.length = size;
        if (last) log[size - 1] = last;
        run = editor.fork(plan, prior, { runId: uid() });
        previousTime = undefined;
        remaining = 0;
        automation = undefined;
        fault = undefined;
        refresh();
      };
    },
    speed(value: number) {
      if ([0.5, 1, 2, 4].includes(value)) {
        speed = value;
        previousTime = undefined;
        refresh();
      }
    },
    automate(input?: PlayerInput) {
      automation = input ? { input, elapsed: 0 } : undefined;
      previousTime = undefined;
      refresh();
    },
    stepTick() {
      if (closed || !paused || run.result || !plan.game.clock) return;
      remaining = 0;
      apply(editor.advance(plan, run, { ticks: 1 }));
    },
    stepBackTick() {
      const entry = log.at(-1);
      if (!entry || entry.input || closed) return;
      log.pop();
      run = editor.fork(plan, entry.before, { runId: uid() });
      automation = undefined;
      previousTime = undefined;
      remaining = 0;
      fault = undefined;
      refresh();
      if (entry.ticks > 1)
        apply(
          editor.advance(plan, run, { ticks: entry.ticks - 1 }),
          undefined,
          undefined,
          undefined,
          true,
        );
    },
    dispose() {
      closed = true;
      automation = undefined;
      listeners.clear();
    },
  };
}
export type RunSession = ReturnType<typeof createRunSession>;
