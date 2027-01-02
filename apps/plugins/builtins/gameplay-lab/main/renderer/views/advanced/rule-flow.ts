import {
  byId,
  isObject,
  nodes,
  type EditTarget,
  type Part,
  type Predicate,
  type Rule,
  type Value,
} from "../../../editor/protocol";
import type { EditSnapshot } from "../../contracts";
import { ruleList } from "../shared/rules";
import { optionLabel } from "./rule-options";

type Link = { rule: Rule; target: EditTarget };
export function ruleLinks(snap: EditSnapshot): Link[] {
  const { game, sceneId, target: t } = snap;
  const scene = byId(game.scenes, sceneId)!;
  function links(
    rules: Rule[],
    owner: { sceneId?: string; prototypeId?: string },
  ) {
    return rules.map((rule): Link => ({
      rule,
      target: { kind: "rule", id: rule.id, ...owner },
    }));
  }
  if (t.kind === "game") return links(game.rules ?? [], {});
  if (t.kind === "scene") return links(scene.rules, { sceneId });
  if (t.kind === "prototype")
    return links(byId(game.prototypes, t.id)?.rules ?? [], {
      prototypeId: t.id,
    });
  if (t.kind === "node")
    return links(
      scene.rules.filter((r) => r.ownerId === t.id),
      { sceneId },
    );
  if (t.kind === "rule") {
    const rule = byId(ruleList(snap, t), t.id);
    return rule ? [{ rule, target: t }] : [];
  }
  const related = new Map<Rule, Link>();
  for (const { source } of snap.references(t).uses) {
    if (source.kind !== "rule") continue;
    const rule = byId(ruleList(snap, source), source.id);
    if (rule) related.set(rule, { rule, target: source });
  }
  return [...related.values()];
}

const operators: Record<string, string> = {
  eq: "=",
  ne: "≠",
  neq: "≠",
  lt: "<",
  lte: "≤",
  gt: ">",
  gte: "≥",
};
export function describeFlow(snap: EditSnapshot, { rule, target }: Link) {
  const game = snap.game,
    scene = byId(game.scenes, target.sceneId ?? snap.sceneId)!;
  const names = nodes(scene.root);
  const definitions = snap.describe().definitions;
  function value(v: Value | undefined): string {
    if (v === undefined) return "";
    if (Array.isArray(v)) return v.map(value).join("、");
    if (!isObject(v))
      return typeof v === "boolean" ? (v ? "是" : "否") : String(v);
    const id = String(v.id ?? "");
    if (v.ref === "param") {
      const p = byId((v.scope === "game" ? game : scene).parameters, id);
      return p ? p.label + " (" + p.value + ")" : id;
    }
    if (v.ref === "attr")
      return (
        (byId(scene.attributes, id) ?? byId(game.attributes, id))?.label ?? id
      );
    if (v.ref === "global") return byId(game.globals, id)?.label ?? id;
    if (v.ref === "node") return byId(names, id)?.name ?? id;
    if (v.ref === "prototype") return byId(game.prototypes, id)?.name ?? id;
    if (v.ref === "scene") return byId(game.scenes, id)?.name ?? id;
    if (v.ref === "prop" && typeof v.key === "string") {
      const source =
        v.of === "self"
          ? rule.ownerId
          : isObject(v.of) && v.of.ref === "node"
            ? String(v.of.id)
            : undefined;
      const owner = source && byId(names, source);
      if (owner) {
        const key = definitions.find(
          (d) => d.kind === "component" && d.type === owner.type,
        )?.fields?.[v.key]?.label;
        return owner.name + " · " + (key ?? v.key);
      }
      return v.key;
    }
    if (v.neg !== undefined) return "−" + value(v.neg);
    if (Array.isArray(v.text)) return v.text.map(value).join("");
    if (typeof v.type === "string" && isObject(v.args))
      return describe({ type: v.type, args: v.args }, "action");
    return (
      id ||
      Object.entries(v)
        .map(([k, item]) => k + " " + value(item))
        .join("，")
    );
  }
  function describe(
    p: Part,
    kind: "event" | "condition" | "action" | "query",
  ): string {
    const def = definitions.find((d) => d.kind === kind && d.type === p.type);
    const a = p.args,
      label = def?.label ?? p.type;
    if (p.type === "core.compare")
      return [
        value(a.left),
        operators[String(a.op)] ?? value(a.op),
        value(a.right),
      ].join(" ");
    if (p.type === "core.add")
      return (
        value(a.target) +
        " " +
        ((isObject(a.delta) && a.delta.neg !== undefined) ||
        (typeof a.delta === "number" && a.delta < 0)
          ? ""
          : "+") +
        value(a.delta)
      );
    if (p.type === "core.set") return value(a.target) + " ← " + value(a.value);
    if (p.type === "core.command") return label + " · " + value(a.label);
    if (p.type === "core.report") return label + " · " + value(a.message);
    const details = Object.entries(a).map(([key, v]) => {
      const field = def?.fields?.[key];
      const text =
        typeof v === "string" &&
        (field?.kind === "enum" || field?.kind === "subject")
          ? optionLabel(v)
          : value(v);
      return (field?.label ?? key) + " " + text;
    });
    return [label, ...details].join(" · ");
  }
  function condition(p: Predicate): string {
    if ("all" in p) return p.all.map(condition).join(" 且 ");
    if ("any" in p) return "(" + p.any.map(condition).join(" 或 ") + ")";
    if ("not" in p) return "不满足 (" + condition(p.not) + ")";
    return describe(p, "condition");
  }
  function selection({
    from,
    where,
    orderBy,
    pick,
  }: NonNullable<Rule["select"]>) {
    const source =
      from.type === "children"
        ? value(from.parent) + " 的子项"
        : from.type === "nodes"
          ? (definitions.find(
              (d) => d.kind === "component" && d.type === from.component,
            )?.label ?? from.component)
          : (from.parent ? value(from.parent) + " 下的 " : "") +
            (byId(game.prototypes, from.prototypeId)?.name ??
              from.prototypeId) +
            "实例";
    const method =
      pick.mode === "all"
        ? "选取全部"
        : pick.mode === "player"
          ? "玩家选择 " +
            (pick.min === pick.max ? pick.min : pick.min + "–" + pick.max) +
            " 个"
          : (pick.mode === "random" ? "随机选 " : "取前 ") + pick.count + " 个";
    const order = orderBy
      ?.map(
        (sort) =>
          describe(sort, "query") +
          (sort.direction === "asc" ? " 升序" : " 降序"),
      )
      .join("，");
    return [source, where && condition(where), order, method]
      .filter(Boolean)
      .join(" · ");
  }
  return {
    event: describe(rule.on, "event"),
    condition: rule.when ? condition(rule.when) : undefined,
    selection: rule.select && selection(rule.select),
    actions: rule.then.map((a) => describe(a, "action")),
  };
}
