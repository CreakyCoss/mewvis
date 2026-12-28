import {
  byId,
  equal,
  isObject,
  nodes,
  type Node,
  type Part,
  type Predicate,
  type Rule,
  type Scene,
} from "../../protocol";

// A named node and a fixed rule owner have a known set of mounted attributes.
// An instance can acquire its attributes at a spawn site, so it is checked in the transaction.
export function checkSubjects(
  rule: Rule,
  scene: Scene | undefined,
  owner: Node | undefined,
  issue: (code: string, message: string) => void,
) {
  const guards: unknown[] = [];
  function collect(p: Predicate) {
    if ("type" in p) {
      if (p.type === "core.hasAttribute") guards.push(p.args.attribute);
    } else if ("not" in p) collect(p.not);
    else ("all" in p ? p.all : p.any).forEach(collect);
  }
  if (rule.when) collect(rule.when);
  if (rule.select?.where) collect(rule.select.where);
  const fixed = scene ? nodes(scene.root) : [];
  function subject(who: unknown, context: "rule" | "query" | "item") {
    if (who === "candidate" && context !== "query")
      issue("INVALID_SUBJECT", "候选对象只能用于筛选和排序");
    if (who === "item" && context !== "item")
      issue("INVALID_SUBJECT", "选中对象只能用于逐项执行");
  }
  function visit(value: unknown, context: "rule" | "query" | "item") {
    if (Array.isArray(value)) {
      for (const item of value) visit(item, context);
      return;
    }
    if (!isObject(value)) return;
    if (value.ref === "attr" || value.ref === "prop") {
      subject(value.of, context);
      const node =
        isObject(value.of) && value.of.ref === "node"
          ? byId(fixed, String(value.of.id))
          : value.of === "self" && rule.ownerId
            ? owner
            : undefined;
      if (
        node &&
        value.ref === "attr" &&
        !Object.hasOwn(node.initial ?? {}, String(value.id)) &&
        !guards.some((g) => equal(g, value))
      ) {
        issue("REFERENCE_IN_USE", node.name + " 未挂载属性 · " + value.id);
      }
    }
    if (value.type === "core.each" && isObject(value.args)) {
      visit(value.args.actions, "item");
      return;
    }
    for (const item of Object.values(value)) visit(item, context);
  }
  visit(rule.when, "rule");
  visit(rule.on, "rule");
  visit(rule.select, "query");
  visit(rule.then, "rule");
  function checkSubject(p: Part, nested = false) {
    if (p.args.subject !== undefined)
      subject(p.args.subject, nested ? "item" : "rule");
    if (p.type === "core.each" && Array.isArray(p.args.actions))
      for (const action of p.args.actions) checkSubject(action as Part, true);
  }
  for (const action of rule.then) checkSubject(action);
}
