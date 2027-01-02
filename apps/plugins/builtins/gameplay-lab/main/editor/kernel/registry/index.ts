import type { Definition, LogicModule } from "../../extension";
import {
  freeze,
  type Catalog,
  type DefinitionKind,
  type Description,
} from "../../protocol";
import { Problem } from "../document";

export function register(modules: LogicModule[]) {
  const all = new Map<string, LogicModule>();
  const definitions = new Map<string, Definition>();
  const catalog: Catalog = { modules: {}, definitions: [] };
  for (const mod of modules) {
    if (
      !/^[a-z][a-z0-9-]*$/.test(mod.id) ||
      all.has(mod.id) ||
      !Number.isSafeInteger(mod.major) ||
      mod.major < 1
    )
      throw new Problem("MODULE_CONFLICT", "模块重复或版本无效 · " + mod.id);
    all.set(mod.id, mod);
  }
  const visiting = new Set<string>();
  function load(id: string, major: number) {
    const module = all.get(id);
    if (!module || major !== module.major)
      throw new Problem("MODULE_MISSING", "缺少逻辑模块 " + id + "@" + major);
    if (visiting.has(id))
      throw new Problem("MODULE_CYCLE", "模块循环依赖 · " + id);
    if (Object.hasOwn(catalog.modules, id)) return;
    visiting.add(id);
    for (const key of Object.keys(module.requires).sort())
      load(key, module.requires[key]);
    visiting.delete(id);
    catalog.modules[id] = module.major;
    for (const def of module.definitions) {
      const key = def.kind + ":" + def.type;
      if (
        !def.type.startsWith(id + ".") ||
        !/^\w[\w-]*\.[A-Za-z][\w.-]*$/.test(def.type) ||
        definitions.has(key)
      )
        throw new Problem("DEFINITION_CONFLICT", "定义无效或重复 · " + key);
      if (
        (def.kind === "condition" && !def.check) ||
        (def.kind === "action" && !def.execute) ||
        (def.kind === "query" && !def.query)
      )
        throw new Problem(
          "IMPLEMENTATION_MISSING",
          "未提供执行函数 · " + def.type,
        );
      const {
        type,
        kind,
        label,
        domain,
        fields,
        creation,
        provides,
        parents,
        children,
        requires,
        access,
      } = def;
      if (
        !label?.trim() ||
        ![
          "component",
          "event",
          "condition",
          "action",
          "query",
          "capability",
        ].includes(kind)
      )
        throw new Problem("INVALID_DEFINITION", "定义种类或名称无效 · " + type);
      if (kind === "capability" && access !== "read" && access !== "write")
        throw new Problem(
          "CAPABILITY_MISSING",
          "需要明确能力的读写权限 · " + type,
        );
      for (const [name, field] of Object.entries(fields ?? {})) {
        if (
          !name.trim() ||
          !field.label?.trim() ||
          (field.min ?? -Infinity) > (field.max ?? Infinity) ||
          (field.kind === "enum" &&
            (!field.choices?.length ||
              new Set(field.choices).size !== field.choices.length))
        )
          throw new Problem(
            "INVALID_FIELD",
            "字段声明无效 · " + type + "." + name,
          );
      }
      for (const name of [
        ...(provides ?? []),
        ...(parents ?? []),
        ...(children ?? []),
        ...(requires ?? []),
        ...Object.values(fields ?? {}).flatMap((f) => f.targetTypes ?? []),
      ]) {
        const namespace = name.split(".")[0];
        if (namespace !== id && !Object.hasOwn(module.requires, namespace))
          throw new Problem(
            "MODULE_MISSING",
            type + " 未声明依赖 · " + namespace,
          );
      }
      const description: Description = JSON.parse(
        JSON.stringify({
          type,
          kind,
          label,
          domain,
          fields,
          creation,
          provides,
          parents,
          children,
          requires,
          access,
        }),
      );
      definitions.set(
        key,
        freeze({
          ...def,
          ...structuredClone(description),
          readCapability: { ...def.readCapability },
          writeCapability: { ...def.writeCapability },
        }),
      );
      catalog.definitions.push(description);
    }
  }
  load("core", 1);
  for (const key of [...all.keys()].sort()) load(key, all.get(key)!.major);
  const get = (kind: DefinitionKind, type: string) =>
    definitions.get(kind + ":" + type);
  for (const def of definitions.values()) {
    for (const cap of [...(def.requires ?? []), ...(def.provides ?? [])]) {
      const c = get("capability", cap);
      if (
        !c ||
        (def.provides?.includes(cap) &&
          !(c.access === "write"
            ? def.writeCapability?.[cap]
            : def.readCapability?.[cap]))
      )
        throw new Problem(
          "CAPABILITY_MISSING",
          def.type + " 缺少能力实现 · " + cap,
        );
    }
    for (const [access, handlers] of [
      ["read", def.readCapability],
      ["write", def.writeCapability],
    ] as const) {
      for (const name of Object.keys(handlers ?? {}))
        if (
          !def.provides?.includes(name) ||
          get("capability", name)?.access !== access
        )
          throw new Problem(
            "CAPABILITY_DENIED",
            def.type + " 提供了未声明的能力或权限不符 · " + name,
          );
    }
    if (def.kind === "component")
      for (const cap of def.provides ?? []) {
        const missing = get("capability", cap)?.requires?.find(
          (k) => !def.provides?.includes(k),
        );
        if (missing)
          throw new Problem(
            "CAPABILITY_MISSING",
            def.type + " 缺少前置能力 · " + missing,
          );
      }
    for (const type of [
      ...(def.parents ?? []),
      ...(def.children ?? []),
      ...Object.values(def.fields ?? {}).flatMap((f) => f.targetTypes ?? []),
    ]) {
      if (!get("component", type))
        throw new Problem(
          "COMPONENT_MISSING",
          def.type + " 引用未知组件 " + type,
        );
    }
  }
  const deps = Object.fromEntries(
    [...all].map(([id, m]) => [id, { ...m.requires }]),
  );
  return { catalog: freeze(catalog), get, deps: freeze(deps) };
}
export type Registry = ReturnType<typeof register>;
