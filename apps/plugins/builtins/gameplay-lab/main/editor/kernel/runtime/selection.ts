import { ensure, type ReadContext } from "../../extension";
import {
  identity,
  type Entity,
  type Identity,
  type Options,
  type Predicate,
  type Selection,
  type Stamp,
} from "../../protocol";
import { requireValue } from "../document";
import type { Registry } from "../registry";
export function testPredicate(
  registry: Registry,
  ctx: ReadContext,
  when?: Predicate,
): boolean {
  if (!when) return true;
  if ("all" in when)
    return when.all.every((p) => testPredicate(registry, ctx, p));
  if ("any" in when)
    return when.any.some((p) => testPredicate(registry, ctx, p));
  if ("not" in when) return !testPredicate(registry, ctx, when.not);
  return requireValue(registry.get("condition", when.type)?.check)(
    ctx,
    when.args,
  );
}
export function options(
  registry: Registry,
  ctx: ReadContext,
  bind: (item: Entity) => ReadContext,
  stamp: Stamp,
  s?: Selection,
): Options {
  if (!s) return { stamp, candidates: [], min: 0, max: 0, mode: "none" };
  const { from, pick, where, orderBy = [] } = s;
  const parentId = from.type !== "nodes" ? from.parent?.id : undefined;
  const raw =
    from.type === "children"
      ? ctx.children(ctx.entity(from.parent))
      : ctx.entities.filter((e) =>
          from.type === "nodes"
            ? typeof e.id === "string" && e.type === from.component
            : e.prototypeId === from.prototypeId &&
              (parentId === undefined || parentId === e.parent),
        );
  // Fixed nodes are sorted by stable identity, independent of visual stacking.
  if (from.type === "nodes")
    raw.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const list = raw.flatMap((e) => {
    const scoped = bind(e);
    if (!testPredicate(registry, scoped, where)) return [];
    const scores = orderBy.map((order) => {
      const n = requireValue(registry.get("query", order.type)?.query)(
        scoped,
        order.args,
      );
      ensure(Number.isFinite(n), "排序键缺失或不是有效的数");
      return order.direction === "asc" ? n : -n;
    });
    return [{ id: e.id, scores }];
  });
  list.sort((a, b) => {
    for (const [i, n] of a.scores.entries())
      if (n !== b.scores[i]) return n - b.scores[i];
    return 0;
  });
  const candidates = list.map((e) => identity(e.id));
  const [min, max] =
    pick.mode === "all"
      ? [1, candidates.length]
      : pick.mode === "player"
        ? [pick.min, pick.max]
        : [pick.count, pick.count];
  return { stamp, candidates, min, max, mode: pick.mode };
}
export function select(
  options: Options,
  targets: Identity[] | undefined,
  random: (min: number, max: number) => number,
): Identity[] {
  const { mode, min, max, candidates } = options;
  ensure(candidates.length >= min, "可用目标不足");
  if (mode === "player") {
    ensure(
      targets && targets.length >= min && targets.length <= max,
      "请选择 " + min + " 至 " + max + " 个目标",
    );
    const chosen = candidates.filter((c) =>
      targets.some((t) => t.kind === c.kind && t.id === c.id),
    );
    ensure(chosen.length === targets.length, "目标失效、重复或不在选择范围");
    return chosen;
  }
  ensure(!targets, "自动选择不能指定目标");
  if (mode === "random") {
    const left = [...candidates];
    return Array.from(
      { length: min },
      () => left.splice(random(0, left.length - 1), 1)[0],
    );
  }
  return candidates.slice(0, max);
}
