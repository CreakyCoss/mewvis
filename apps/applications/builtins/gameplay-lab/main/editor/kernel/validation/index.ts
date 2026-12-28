import {
  byId,
  isObject,
  nodes,
  readPath,
  type AssetUse,
  type Attribute,
  type DefinitionKind,
  type Diagnostic,
  type EditTarget,
  type Game,
  type Node,
  type Part,
  type Path,
  type Predicate,
  type Rule,
  type Scene,
  type Validation,
  type Value,
} from "../../protocol";
import { diagnostic, shape } from "../document";
import { indexGame, key, target } from "../references";
import type { Registry } from "../registry";
import { behaviorIssue, ruleSubject } from "../registry/behavior";
import { checkSubjects } from "./subjects";
import { resolveFields, resolveStatic, within } from "./values";

export function validate(
  registry: Registry,
  game: Game,
  mode: "draft" | "run" = "draft",
): Validation {
  const diagnostics: Diagnostic[] = [],
    assetUses: AssetUse[] = [];
  const requires: Record<string, number> = { core: 1 };
  const result = (): Validation => ({
    diagnostics,
    assetUses,
    requires,
    saveable: diagnostics.every((d) => !d.blocks.includes("save")),
    playable: diagnostics.every((d) => !d.blocks.includes("play")),
  });
  const malformed = shape(game);
  if (malformed) {
    diagnostics.push(malformed);
    return result();
  }
  const index = indexGame(game);
  let source: EditTarget | undefined;
  let base: Path = [];
  const issue = (
    code: string,
    message: string,
    extra: Path = [],
    level: "draft" | "invalid" | "warning" | "edit" = "edit",
  ) => {
    const blocks: Diagnostic["blocks"] =
      level === "warning"
        ? []
        : level === "draft"
          ? ["play"]
          : level === "edit"
            ? ["play", "commit"]
            : ["play", "save", "commit"];
    diagnostics.push({
      ...diagnostic(code, message, [...base, ...extra], blocks),
      source,
    });
  };
  const locate = (t: EditTarget) => {
    source = t;
    base = index.objects.get(key(t))?.path ?? [];
  };
  for (const p of index.duplicates)
    issue("DUPLICATE_ID", "同一作用域中标识重复", p, "invalid");
  for (const r of index.refs) {
    if (r.target.kind === "asset") {
      const d = readPath(
        game,
        index.objects.get(key(r.source))?.path ?? [],
      ) as Node;
      const field = String(r.path.at(-2));
      assetUses.push({
        path: r.path,
        id: r.target.id,
        required: !!registry.get("component", d.type)?.fields?.[field]
          ?.required,
      });
      continue;
    }
    if (!index.objects.has(key(r.target))) {
      source = r.source;
      base = r.path;
      if (r.kind === "authoring" || r.kind === "layout")
        issue("STALE_HINT", "编辑提示引用的对象不存在", [], "warning");
      else if (r.path[0] === "entrySceneId")
        issue("ENTRY_IN_USE", "游戏入口不存在", [], "invalid");
      else
        issue(
          "REFERENCE_IN_USE",
          "无法找到引用目标 · " + r.target.id,
          [],
          "edit",
        );
    }
  }
  function need(id: string) {
    if (Object.hasOwn(requires, id)) return;
    requires[id] = registry.catalog.modules[id] ?? game.requires[id] ?? 1;
    for (const dependency of Object.keys(registry.deps[id] ?? {}))
      need(dependency);
  }
  function definition(kind: DefinitionKind, type: string) {
    need(type.split(".")[0]);
    const def = registry.get(kind, type);
    if (!def)
      issue("UNKNOWN_DEFINITION", "缺少逻辑定义 · " + type, [], "draft");
    return def;
  }
  function literal(value: Value, s?: Scene) {
    try {
      return resolveStatic(game, s, value);
    } catch {
      return undefined;
    }
  }
  function checkValue(d: Attribute, value: Value, s?: Scene, extra: Path = []) {
    const v = literal(value, s);
    if (v !== undefined && !within(d, v))
      issue(
        "DEPENDENT_VALUE_OUT_OF_RANGE",
        d.label + " 的初始值不符合定义",
        extra,
      );
  }
  function checkDefinitions(v: Game | Scene, s?: Scene) {
    for (const d of [
      ...v.attributes,
      ...v.parameters,
      ...(!s ? game.globals : []),
    ]) {
      locate(
        target(
          "initial" in d ? "global" : "value" in d ? "param" : "attribute",
          d.id,
          s?.id,
        ),
      );
      if (s && !("value" in d) && byId(game.attributes, d.id))
        issue("ATTRIBUTE_SHADOWED", "局部属性不能与公共属性同名 · " + d.id);
      if (
        (d.min ?? -Infinity) > (d.max ?? Infinity) ||
        ("value" in d && !within(d, d.value))
      )
        issue("VALUE_OUT_OF_RANGE", d.label + " 超出范围或类型不匹配");
      if ("initial" in d) checkValue(d, d.initial as Value);
    }
  }
  function initial(values: Node["initial"], s?: Scene) {
    for (const [id, value] of Object.entries(values ?? {})) {
      const d = byId(s?.attributes ?? [], id) ?? byId(game.attributes, id);
      if (d) checkValue(d, value, s, ["initial", id]);
    }
  }
  function rules(list: Rule[] | undefined, s?: Scene, prototypeId?: string) {
    const domain = !s && !prototypeId ? "game" : "scene";
    for (const rule of list ?? []) {
      locate(target("rule", rule.id, s?.id, prototypeId));
      const actorNode = ruleSubject(game, rule, s, prototypeId);
      const component = actorNode && registry.get("component", actorNode.type);
      checkSubjects(rule, s, actorNode, issue);
      const part = (kind: DefinitionKind, p: Part) => {
        const def = definition(kind, p.type);
        if (!def) return;
        const problem = behaviorIssue(def, domain, component);
        if (problem) issue(problem.code, problem.message);
        if (def.fields) {
          for (const key of Object.keys(p.args)) {
            if (!Object.hasOwn(def.fields, key))
              issue("ARGUMENT_INVALID", def.label + " 未声明参数 · " + key);
          }
        }
        for (const [k, f] of Object.entries(def.fields ?? {})) {
          const value = p.args[k];
          if (f.required && value === undefined)
            issue("MISSING_ARGUMENT", "缺少参数 · " + f.label);
          if (
            value !== undefined &&
            f.choices &&
            !f.choices.includes(String(value))
          )
            issue("ARGUMENT_INVALID", "选项无效 · " + f.label);
          if (value === undefined) continue;
          const ref =
            isObject(value) && typeof value.id === "string" && value.id.trim()
              ? value.ref
              : undefined;
          if (
            (f.kind === "variable" &&
              ref !== "attr" &&
              (ref !== "global" || p.type === "core.hasAttribute")) ||
            ((f.kind === "scene" ||
              f.kind === "prototype" ||
              f.kind === "asset") &&
              ref !== f.kind) ||
            (f.kind === "subject" &&
              ref !== "node" &&
              !(
                typeof value === "string" &&
                ["self", "actor", "target", "item", "candidate"].includes(value)
              )) ||
            (f.kind === "node" &&
              ref !== "node" &&
              !(
                isObject(value) &&
                value.ref === "prop" &&
                typeof value.key === "string"
              )) ||
            (f.kind === "object" && typeof value !== "object") ||
            (["number", "integer", "boolean", "string"].includes(f.kind) &&
              !within(
                { id: k, ...f, type: f.kind as Attribute["type"] },
                literal(value, s),
              ))
          )
            issue("ARGUMENT_INVALID", "参数类型不匹配 · " + f.label);
          if (
            f.kind === "variable" &&
            isObject(value) &&
            (p.type === "core.add" || p.type === "core.randomInt")
          ) {
            const address = String(value.id);
            const d =
              ref === "global"
                ? byId(game.globals, address)
                : (byId(s?.attributes ?? [], address) ??
                  byId(game.attributes, address));
            if (d && d.type !== "integer" && d.type !== "number")
              issue("ARGUMENT_INVALID", "数值操作需要数值属性或全局变量");
          }
          if (f.targetTypes && isObject(value) && value.ref === "node" && s) {
            const n = byId(nodes(s.root), String(value.id));
            if (n && !f.targetTypes.includes(n.type))
              issue("TARGET_TYPE_MISMATCH", f.label + " 的目标类型不正确");
          }
        }
        def.validatePart?.(p.args, (code, message) => issue(code, message));
        if (p.type === "core.timer" && p.args.scope !== domain)
          issue("DOMAIN_MISMATCH", "计时器所属域错误");
        if (p.type === "core.schedule" || p.type === "core.cancel") {
          if (domain === "game" && p.args.scope !== "game")
            issue("DOMAIN_MISMATCH", "整局规则只能操作整局任务");
          const trigger = p.args.trigger;
          if (isObject(trigger)) {
            if (trigger.type === "ticks" && !game.clock)
              issue("MISSING_CLOCK", "按刻触发需要设置游戏时钟");
            if (trigger.type === "event") {
              const on = trigger.on as Part;
              const event = definition("event", on.type);
              if (
                (event?.domain !== "both" && event?.domain !== p.args.scope) ||
                [
                  "core.settled",
                  "core.batch",
                  "core.timer",
                  "core.command",
                ].includes(on.type)
              )
                issue("INVALID_TRIGGER", "任务触发事件不适用");
            }
          }
        }
        if (p.type === "core.spawn" && isObject(p.args.initial))
          initial(p.args.initial as Node["initial"], s);
      };
      function predicate(p: Predicate) {
        if ("type" in p) part("condition", p);
        else if ("not" in p) predicate(p.not);
        else ("all" in p ? p.all : p.any).forEach(predicate);
      }
      part("event", rule.on);
      if (rule.when) predicate(rule.when);
      if (rule.select) {
        if (domain === "game")
          issue("DOMAIN_MISMATCH", "整局规则不能选择场景对象");
        const { pick, where, orderBy, from } = rule.select;
        if (from.type === "nodes") definition("component", from.component);
        if (where) predicate(where);
        for (const item of orderBy ?? []) part("query", item);
        if (
          pick.mode === "player" &&
          (rule.on.type !== "core.command" || pick.max < pick.min)
        )
          issue("INVALID_SELECTION", "手选只适用于玩家操作且数量须有效");
      }
      function action(p: Part, i: number, items: Part[], nested = false) {
        part("action", p);
        const end = ["core.finish", "core.enterScene"].includes(p.type);
        if (end && (i !== items.length - 1 || nested))
          issue("AFTER_TERMINAL", "结局或场景跳转只能放在末尾");
        if (rule.on.type === "core.settled" && (!end || rule.then.length !== 1))
          issue("INVALID_SETTLED", "结算检查只能跳转或结束");
        if (
          rule.on.type === "core.batch" &&
          p.type !== "core.add" &&
          p.type !== "core.each"
        )
          issue("INVALID_BATCH", "同时结算仅允许整数增减");
        if (p.type === "core.each") {
          if (!rule.select) issue("INVALID_SELECTION", "逐项执行需要选择目标");
          (p.args.actions as Part[]).forEach((a, j, list) =>
            action(a, j, list, true),
          );
        }
      }
      rule.then.forEach((p, i, list) => action(p, i, list));
      if (!s) {
        function scopeCheck(v: unknown) {
          if (Array.isArray(v)) {
            v.forEach(scopeCheck);
            return;
          }
          if (!isObject(v)) return;
          if (
            v.ref === "node" ||
            v.ref === "scene" ||
            (v.ref === "param" && v.scope === "scene") ||
            (domain === "game" &&
              ["attr", "count", "prop", "prototype"].includes(String(v.ref)))
          )
            issue("DOMAIN_MISMATCH", "跨域引用了场景内的数据");
          Object.values(v).forEach(scopeCheck);
        }
        scopeCheck(rule);
      }
    }
  }
  checkDefinitions(game);
  rules(game.rules);
  for (const proto of game.prototypes) {
    locate(target("prototype", proto.id));
    const component = definition("component", proto.type);
    if (component?.creation === "fixed")
      issue("FIXED_COMPONENT", "该组件不能实例化");
    initial(proto.initial);
    rules(proto.rules, undefined, proto.id);
  }
  for (const s of game.scenes) {
    checkDefinitions(s, s);
    const entries = nodes(s.root),
      parents = new Map<string, Node>();
    for (const n of entries)
      for (const child of n.children ?? []) parents.set(child.id, n);
    for (const n of entries) {
      locate(target("node", n.id, s.id));
      const parent = parents.get(n.id);
      if ((n === s.root) !== (n.type === "core.root"))
        issue("INVALID_ROOT", "根组件类型或层级不正确", [], "invalid");
      const def = definition("component", n.type);
      if (def?.creation === "instance")
        issue("INSTANCE_ONLY", "该组件只能通过原型生成");
      if (parent) {
        const parentDef = registry.get("component", parent.type);
        if (
          (def?.parents && !def.parents.includes(parent.type)) ||
          (parentDef?.children && !parentDef.children.includes(n.type))
        )
          issue("INVALID_PARENT", "不支持放入该父组件");
      }
      initial(n.initial, s);
      for (const [k, f] of Object.entries(def?.fields ?? {})) {
        const raw = n.props?.[k],
          value = raw === undefined ? undefined : literal(raw, s);
        if (raw === undefined && f.required)
          issue(
            "UNBOUND_TARGET",
            n.name + " 需要补充" + f.label,
            ["props", k],
            "draft",
          );
        if (value === undefined) continue;
        if (f.kind === "node") {
          const id =
            isObject(value) && value.ref === "node"
              ? String(value.id)
              : undefined;
          const obj = id && byId(entries, id);
          if (
            !id ||
            (obj && f.targetTypes && !f.targetTypes.includes(obj.type))
          )
            issue("TARGET_TYPE_MISMATCH", f.label + " 的目标类型不正确", [
              "props",
              k,
            ]);
        } else if (f.kind === "asset") {
          if (!isObject(value) || value.ref !== "asset")
            issue("TARGET_TYPE_MISMATCH", "需要资源引用", ["props", k]);
        } else if (
          ["string", "number", "boolean", "integer", "enum"].includes(f.kind) &&
          !within({ id: k, ...f, type: f.kind as Attribute["type"] }, value)
        )
          issue(
            "VALUE_OUT_OF_RANGE",
            n.name + " 的" + f.label + " 不符合约束",
            ["props", k],
          );
      }
      if (def?.validate)
        try {
          def.validate({
            game,
            scene: s,
            node: n,
            parent,
            fields: resolveFields(game, s, n.props),
            find: (id) => byId(entries, id),
            parentOf: (id) => parents.get(id),
            props: (x) => resolveFields(game, s, x.props),
            issue: (code, msg, k) => issue(code, msg, k ? ["props", k] : []),
          });
        } catch (e) {
          issue(
            "INVALID_COMPONENT",
            e instanceof Error ? e.message : "组件参数无效",
          );
        }
    }
    rules(s.rules, s);
  }
  source = undefined;
  base = ["requires"];
  for (const [name, version] of Object.entries(game.requires)) {
    if (
      !Object.hasOwn(registry.catalog.modules, name) ||
      registry.catalog.modules[name] !== version
    )
      issue(
        "MODULE_MISSING",
        "需要逻辑模块 " + name + "@" + version,
        [name],
        "draft",
      );
  }
  for (const [name, major] of Object.entries(requires)) {
    if (game.requires[name] !== major)
      issue(
        "MODULE_UNDECLARED",
        "模块声明与使用不符 · " + name,
        [name],
        "draft",
      );
  }
  if (
    mode === "run" &&
    !game.scenes.some((s) => s.rules.some((r) => r.on.type === "core.command"))
  )
    issue("NO_COMMAND", "游戏未声明玩家操作", [], "warning");
  return result();
}
