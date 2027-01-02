import {
  ensure,
  referenceId,
  type ReadContext,
  type WriteContext,
} from "../../extension";
import {
  byId,
  isObject,
  freeze,
  type CompiledGame,
  type Entity,
  type EntityId,
  type Fields,
  type Game,
  type Identity,
  type Options,
  type Part,
  type Run,
  type RuntimeEvent,
  type SceneState,
  type SourceRule,
  type Trace,
  type Value,
} from "../../protocol";
import { Problem, requireValue } from "../document";
import type { Registry } from "../registry";
import {
  address,
  entityFor,
  readValue,
  stamp,
  write,
  type Address,
} from "./state";
import { consume, due, pending, schedule, type Pending } from "./tasks";
import { options, select, testPredicate } from "./selection";

export type Listener = SourceRule & { self?: Entity };
type Binding = {
  self?: Entity;
  candidate?: Entity;
  item?: Entity;
  event: RuntimeEvent;
};
type Delta = {
  address: Address;
  sum: number;
  clamp: boolean;
  sources: string[];
};
export const commandEvent = (owner: EntityId): RuntimeEvent => ({
  type: "core.command",
  domain: "scene",
  actor: owner,
  data: {},
});

// One external input or logical tick owns one private working copy. A thrown
// diagnostic discards this entire instance, including IDs, timer tokens and RNG.
export class Transaction {
  readonly game: Game;
  readonly trace: Trace;
  private queue: Pending[] = [];
  private deltas?: Map<string, Delta>;
  private source = "start";
  private sourceRule?: import("../../protocol").EditTarget;
  private traceSource(subject?: EntityId) {
    const origin =
      typeof subject === "number" ? this.find(subject).origin : undefined;
    return {
      source: this.source,
      rule: this.sourceRule,
      sceneId: this.run.sceneId,
      ...(origin ? { origin } : {}),
    };
  }
  private work = 0;
  private transitions = 0;
  private spawns = new Map<string, number>();
  constructor(
    readonly registry: Registry,
    readonly plan: CompiledGame,
    readonly run: Run,
    kind: Trace["kind"],
  ) {
    this.game = plan.game;
    this.trace = {
      kind,
      tick: run.tick,
      sceneId: run.sceneId,
      draws: [],
      reports: [],
      changes: [],
      events: [],
      selected: [],
    };
  }
  get scene() {
    return requireValue(byId(this.game.scenes, this.run.sceneId));
  }
  get state() {
    return requireValue(byId(this.run.scenes, this.run.sceneId));
  }
  get current() {
    return requireValue(this.plan.plans.get(this.run.sceneId));
  }
  private count(n = 1) {
    this.work += n;
    if (
      this.work > 20000 ||
      this.queue.length > 2048 ||
      this.trace.events.length > 1024
    )
      throw new Problem("EXECUTION_LIMIT", "触发次数超限 · " + this.source);
  }
  private find(id: EntityId) {
    return requireValue(
      this.state.entities.find((e) => e.id === id),
      "对象已失效 · " + id,
    );
  }
  // Extensions never receive the mutable transaction object. A property update
  // invalidates its current projection, while prior reads remain immutable.
  private views = new WeakMap<Entity, Entity>();
  private owners = new WeakMap<Entity, Entity>();
  private expose = (item: Entity): Entity => {
    if (Object.isFrozen(item)) return item;
    let view = this.views.get(item);
    if (!view) {
      view = freeze({
        ...item,
        attrs: { ...item.attrs },
        state: { ...item.state },
      });
      this.views.set(item, view);
      this.owners.set(view, item);
    }
    return view;
  };
  private writable(view: Entity) {
    const item = this.owners.get(view);
    ensure(item && this.find(view.id) === item, "对象不属于当前事务");
    return item;
  }
  private random = (min: number, max: number) => {
    ensure(
      Number.isSafeInteger(min) &&
        Number.isSafeInteger(max) &&
        max >= min &&
        max - min < 4294967296,
      "随机范围无效",
    );
    // Fixed 32-bit game generator with rejection sampling for non-power-of-two ranges.
    const range = max - min + 1,
      ceiling = Math.floor(4294967296 / range) * range;
    do {
      this.count();
      this.run.rng = (Math.imul(1664525, this.run.rng) + 1013904223) >>> 0;
    } while (this.run.rng >= ceiling);
    const value = min + Math.floor(this.run.rng / (ceiling / range));
    this.trace.draws.push({ min, max, value, source: this.source });
    return value;
  };
  private push(event: RuntimeEvent) {
    this.queue.push({ event });
  }
  read(b: Binding): ReadContext {
    const { event, self } = b;
    const globalOnly = event.domain === "game";
    const requireScene = () => ensure(!globalOnly, "整局规则不能读取场景");
    const resolve = (subject: Value = "self"): Entity => {
      requireScene();
      if (isObject(subject) && subject.ref === "node")
        return this.find(String(subject.id));
      if (subject === "actor" || subject === "target")
        return this.find(
          requireValue(event[subject], "事件缺少对象 · " + subject),
        );
      if (subject === "self" || subject === "item" || subject === "candidate")
        return this.find(requireValue(b[subject], "缺少对象 · " + subject).id);
      throw new Problem("INVALID_SUBJECT", "无效的对象引用");
    };
    const entity = (subject?: Value) => this.expose(resolve(subject));
    const entities = () =>
      globalOnly ? [] : this.state.entities.map(this.expose);
    const read = (v: Value) =>
      readValue(
        this.game,
        this.run,
        this.scene,
        this.state,
        entity,
        event.data,
        v,
        globalOnly,
      );
    const ctx: ReadContext = {
      self: self && this.expose(self),
      event: freeze(event),
      entity,
      find: (id) => {
        requireScene();
        return this.expose(this.find(id));
      },
      get entities() {
        return Object.freeze(entities());
      },
      read,
      number: (v) => {
        const num = read(v);
        ensure(
          typeof num === "number" && Number.isFinite(num),
          "表达式必须返回数值",
        );
        return num;
      },
      children: (e) => {
        requireScene();
        return this.state.entities
          .filter((n) => n.parent === e.id)
          .sort((a, b) => a.order - b.order)
          .map(this.expose);
      },
      supports: (e, k) =>
        !globalOnly &&
        !!this.registry.get("component", e.type)?.provides?.includes(k),
      capability: (e, k) => {
        requireScene();
        return requireValue(
          this.registry.get("component", e.type)?.readCapability?.[k],
          "缺少只读能力 · " + k,
        )(ctx, e);
      },
    };
    return ctx;
  }
  private writer(b: Binding, selected: Identity[] = []): WriteContext {
    const base = this.read(b);
    const requireScene = () =>
      ensure(b.event.domain === "scene", "整局规则不能修改场景");
    const ctx: WriteContext = Object.assign(Object.create(base), {
      random: this.random,
      state: (view, patch) => {
        requireScene();
        const e = this.writable(view);
        this.views.delete(e);
        const before = e.state;
        e.state = { ...before, ...structuredClone(patch) };
        this.trace.changes.push({
          source: this.source,
          kind: "state",
          subject: e.id,
          before,
          after: e.state,
        });
      },
      invoke: (e, cap, a) => {
        requireScene();
        this.writable(e);
        requireValue(
          this.registry.get("component", e.type)?.writeCapability?.[cap],
          "缺少可写能力 · " + cap,
        )(ctx, e, a);
      },
      write: (ref, value, flags = {}) => {
        const a = address(
          this.run,
          (subject) => this.writable(base.entity(subject)),
          ref,
        );
        if (this.deltas) {
          ensure(
            flags.add &&
              typeof value === "number" &&
              Number.isSafeInteger(value) &&
              Number.isSafeInteger(a.object[a.id]),
            "同时结算只允许整数增减",
          );
          const key = JSON.stringify([a.owner, a.id]);
          const entry = this.deltas.get(key) ?? {
            address: a,
            sum: 0,
            clamp: !!flags.clamp,
            sources: [],
          };
          entry.sources.push(this.source);
          ensure(entry.clamp === !!flags.clamp, "同一目标的越界策略冲突");
          entry.sum += value;
          ensure(Number.isSafeInteger(entry.sum), "同时结算越界");
          this.deltas.set(key, entry);
        } else {
          if (a.owner !== undefined) this.views.delete(this.find(a.owner));
          this.trace.changes.push({
            ...this.traceSource(a.owner),
            ...write(this.game, this.scene, a, value, flags),
          });
        }
      },
      emit: (type, data = {}, actor = base.self, target, guard) => {
        requireScene();
        const event = this.registry.get("event", type);
        ensure(event && event.domain !== "game", "场景事件未注册 · " + type);
        ensure(
          ![
            "core.command",
            "core.sceneEntered",
            "core.settled",
            "core.timer",
          ].includes(type),
          "不能伪造引擎事件",
        );
        this.push({
          type,
          domain: "scene",
          data: structuredClone(data),
          actor: actor && this.writable(actor).id,
          target: target && this.writable(target).id,
          guard:
            guard !== undefined && actor
              ? { owner: actor.id, sequence: guard }
              : undefined,
        });
      },
      signal: (name, game) => {
        if (!game) requireScene();
        this.push({
          type: "core.signal",
          domain: game ? "game" : "scene",
          actor: game ? undefined : b.self?.id,
          data: { name },
        });
      },
      report: (text) => this.trace.reports.push(text),
      schedule: (args, cancel) =>
        schedule(
          this.run,
          this.state,
          this.game,
          args,
          args.scope === "game" ? undefined : base.entity(args.subject).id,
          cancel,
        ),
      spawn: (a) => this.spawn(a, base),
      transfer: (view, from, to) => {
        requireScene();
        const item = this.writable(view);
        this.writable(from);
        this.writable(to);
        this.views.delete(item);
        ensure(
          item.parent === from.id && from.id !== to.id,
          "物品已离开来源容器",
        );
        this.checkParent(item, to);
        item.parent = to.id;
        item.order = this.state.nextOrder++;
        this.trace.changes.push({
          source: this.source,
          kind: "transfer",
          subject: item.id,
          before: from.id,
          after: to.id,
        });
      },
      destroy: (view, reason) => {
        requireScene();
        const item = this.writable(view);
        ensure(typeof item.id === "number", "只能销毁运行实例");
        const i = this.state.entities.indexOf(item);
        ensure(i >= 0, "对象已销毁");
        this.state.entities.splice(i, 1);
        this.state.tasks = this.state.tasks.filter(
          (t) => t.subject !== item.id,
        );
        this.trace.changes.push({
          source: this.source,
          kind: "destroy",
          subject: item.id,
          before: { ...item.attrs, ...item.state },
          after: reason,
        });
      },
      each: (actions) => {
        for (const t of selected)
          this.execute({ ...b, item: this.find(t.id) }, actions, []);
      },
      finish: (outcome, message) => {
        requireScene();
        this.run.result = { outcome, message };
        this.queue = [];
      },
      enter: (id, resume) => {
        requireScene();
        this.enter(id, resume);
      },
    } satisfies Omit<WriteContext, keyof ReadContext>);
    return ctx;
  }
  private checkParent(e: Entity, parent: Entity) {
    const parents = this.registry.get("component", e.type)?.parents;
    const children = this.registry.get("component", parent.type)?.children;
    ensure(
      (!parents || parents.includes(parent.type)) &&
        (!children || children.includes(e.type)),
      "对象不适用于此容器",
    );
    if (parent.props.capacity !== undefined)
      ensure(
        this.state.entities.filter((x) => x.parent === parent.id).length <
          Number(parent.props.capacity),
        "容器已满",
      );
  }
  private spawn(args: Fields, c: ReadContext) {
    const parent = c.entity(args.parent),
      proto = requireValue(
        byId(this.game.prototypes, referenceId(args.prototype, "prototype")),
      );
    const data = {
      ...proto,
      initial: { ...proto.initial, ...(args.initial as Fields) },
      props: { ...proto.props, ...(args.props as Fields) },
    };
    const state = this.state,
      e = entityFor(
        this.game,
        this.scene,
        data,
        state.nextInstance++,
        state.nextOrder++,
        parent.id,
      );
    this.checkParent(e, parent);
    e.prototypeId = proto.id;
    const source = JSON.stringify([
      this.run.sceneId,
      state.generation,
      this.source,
      proto.id,
      parent.id,
    ]);
    const seq = this.spawns.get(source) ?? 0;
    e.origin = JSON.stringify([source, this.run.revision, seq]);
    this.spawns.set(source, seq + 1);
    state.entities.push(e);
    this.initialize(e);
    this.trace.changes.push({
      source: this.source,
      kind: "spawn",
      subject: e.id,
      after: proto.id,
    });
  }
  private initialize(entity: Entity) {
    this.registry.get("component", entity.type)?.initialize?.(
      this.writer({
        self: entity,
        event: { domain: "scene", type: "core.sceneEntered", data: {} },
      }),
    );
  }
  enter(id: string, resume: boolean) {
    this.count();
    if (++this.transitions > 64)
      throw new Problem("EXECUTION_LIMIT", "场景切换次数超限");
    const prev = byId(this.run.scenes, id);
    const restore = !!prev && resume;
    this.queue = this.queue.filter((p) => p.event.domain === "game");
    this.run.sceneId = id;
    this.push({
      type: "core.sceneEntered",
      domain: "scene",
      data: { mode: restore ? "resume" : "reset", firstVisit: !prev },
    });
    if (restore) return;
    const state: SceneState = {
      id,
      generation: (prev?.generation ?? 0) + 1,
      tick: 0,
      tasks: [],
      entities: [],
      nextOrder: 1,
      nextInstance: 1,
    };
    this.run.scenes = this.run.scenes.filter((x) => x.id !== id);
    this.run.scenes.push(state);
    state.entities = this.current.nodes.map(({ node, parent }) =>
      entityFor(
        this.game,
        this.scene,
        node,
        node.id,
        state.nextOrder++,
        parent,
      ),
    );
    for (const e of [...state.entities]) this.initialize(e);
  }
  listeners(type: string): Listener[] {
    const list: Listener[] = [];
    for (const { rule, prototypeId } of this.current.listeners.get(type) ??
      []) {
      const id = prototypeId ?? rule.ownerPrototypeId;
      if (id) {
        for (const self of this.state.entities)
          if (self.prototypeId === id) list.push({ rule, prototypeId, self });
      } else list.push({ rule, self: this.find(rule.ownerId!) });
    }
    return list;
  }
  private matches(event: RuntimeEvent, on: Part, self?: Entity) {
    if (event.type !== on.type) return false;
    const { scope, ...filters } = on.args;
    if (
      (scope === "actor" && (!self || event.actor !== self.id)) ||
      (scope === "target" && (!self || event.target !== self.id))
    )
      return false;
    if (
      event.type === "core.timer" &&
      (event.domain !== scope || event.target !== self?.id)
    )
      return false;
    const ctx = this.read({ event, self });
    const custom = this.registry.get("event", event.type)?.matches;
    if (custom && !custom(ctx, on.args)) return false;
    return Object.entries(filters).every(
      ([k, v]) => ctx.read(v) === event.data[k],
    );
  }
  private execute(binding: Binding, actions: Part[], selected: Identity[]) {
    for (const part of actions) {
      this.count();
      const def = requireValue(this.registry.get("action", part.type));
      def.preflight?.(this.read(binding), part.args);
      requireValue(def.execute)(this.writer(binding, selected), part.args);
    }
  }
  candidates(item: Listener, event: RuntimeEvent): Options {
    const b = { self: item.self, event };
    const ctx = this.read(b);
    this.count(item.rule.select ? this.state.entities.length : 1);
    const selection = options(
      this.registry,
      ctx,
      (candidate) => this.read({ ...b, candidate }),
      stamp(this.run),
      item.rule.select,
    );
    if (selection.mode === "player")
      selection.candidates = selection.candidates.filter((h) =>
        this.visible(this.find(h.id)),
      );
    return selection;
  }
  visible(entity: Entity): boolean {
    if (entity.props.hidden === true || entity.props.visible === false)
      return false;
    if (entity.parent !== undefined && !this.visible(this.find(entity.parent)))
      return false;
    return (
      this.registry
        .get("component", entity.type)
        ?.active?.(
          this.read({ self: entity, event: commandEvent(entity.id) }),
        ) ?? true
    );
  }
  active(item: Listener, event: RuntimeEvent) {
    if (!item.self) return true;
    return (
      this.registry
        .get("component", item.self.type)
        ?.active?.(this.read({ self: item.self, event })) ?? true
    );
  }
  enabled(item: Listener, event: RuntimeEvent) {
    return testPredicate(
      this.registry,
      this.read({ self: item.self, event }),
      item.rule.when,
    );
  }
  perform(item: Listener, event: RuntimeEvent, targets?: Identity[]) {
    const { rule, self, prototypeId } = item;
    if (!this.enabled(item, event)) return false;
    const opts = this.candidates(item, event);
    if (opts.candidates.length < opts.min) return false;
    this.source = JSON.stringify([
      event.domain === "scene" ? this.run.sceneId : "game",
      prototypeId ?? null,
      rule.id,
      self?.origin ?? self?.id,
    ]);
    this.sourceRule = {
      kind: "rule",
      id: rule.id,
      ...(prototypeId
        ? { prototypeId }
        : event.domain === "scene"
          ? { sceneId: this.run.sceneId }
          : {}),
    };
    const chosen = select(opts, targets, this.random);
    this.trace.selected.push(...chosen);
    this.execute({ event, self }, rule.then, chosen);
    return true;
  }
  private dispatch({ event, token }: Pending) {
    this.count();
    const state = this.state,
      domain = event.domain === "scene" ? state : this.run;
    if (token !== undefined && !consume(domain, token)) return;
    if (
      event.guard &&
      state.entities.find((x) => x.id === event.guard?.owner)?.state
        .sequence !== event.guard.sequence
    )
      return;
    this.trace.events.push(event.type);
    const listening = domain.tasks.filter(
      (t) =>
        t.on &&
        this.matches(
          event,
          t.on,
          t.subject === undefined ? undefined : this.find(t.subject),
        ),
    );
    const list: Listener[] =
      event.domain === "game"
        ? (this.game.rules ?? [])
            .filter((r) => r.on.type === event.type)
            .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0))
            .map((rule) => ({ rule }))
        : this.listeners(event.type);
    const epoch = this.transitions;
    if (event.type === "core.batch") this.deltas = new Map();
    for (const item of list) {
      if (this.run.result || epoch !== this.transitions) break;
      if (item.self && !state.entities.includes(item.self)) continue;
      if (
        event.actor !== undefined &&
        !state.entities.some((e) => e.id === event.actor)
      )
        break;
      if (!this.matches(event, item.rule.on, item.self)) continue;
      this.count();
      this.perform(item, event);
    }
    if (this.deltas) {
      for (const { address, sum, clamp, sources } of this.deltas.values())
        this.trace.changes.push({
          ...this.traceSource(address.owner),
          source: JSON.stringify(sources),
          rule: undefined,
          ...write(this.game, this.scene, address, sum, { add: true, clamp }),
        });
      this.deltas = undefined;
      this.views = new WeakMap();
    }
    if (epoch === this.transitions && !this.run.result)
      for (const t of listening)
        if (domain.tasks.includes(t))
          this.queue.push(pending(t, event.domain === "game"));
  }
  drain() {
    do {
      while (this.queue.length && !this.run.result)
        this.dispatch(this.queue.shift()!);
      if (!this.run.result)
        this.dispatch({
          event: { type: "core.settled", domain: "scene", data: {} },
        });
    } while (this.queue.length && !this.run.result);
  }
  tick() {
    this.trace.tick = this.run.tick + 1;
    this.queue.push(...due(this.run, true), ...due(this.state, false));
    if (this.queue.length) this.drain();
  }
}
