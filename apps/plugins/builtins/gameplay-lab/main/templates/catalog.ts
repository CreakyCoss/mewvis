import { freeze, type Scalar } from "../editor/protocol";
import type {
  Template,
  InputValues,
  InputSpec,
  Catalog,
  TemplateManifest,
} from "./contracts";
export class TemplateError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
function accepts(f: InputSpec, v: Scalar) {
  switch (f.type) {
    case "integer":
    case "number":
      return (
        typeof v === "number" &&
        Number.isFinite(v) &&
        (f.type !== "integer" || Number.isSafeInteger(v)) &&
        v >= (f.min ?? -Infinity) &&
        v <= (f.max ?? Infinity)
      );
    case "enum":
      return f.choices?.some((x) => x.value === v);
    default:
      return typeof v === f.type;
  }
}
function normalize(m: TemplateManifest, inputs: InputValues) {
  if (Object.keys(inputs).some((k) => !m.inputs.some((i) => i.id === k)))
    throw new TemplateError("UNKNOWN_INPUT", "存在未声明的创建参数");
  return freeze(
    Object.fromEntries(
      m.inputs.map((f) => {
        const value = Object.hasOwn(inputs, f.id) ? inputs[f.id] : f.default;
        if (!accepts(f, value))
          throw new TemplateError("BAD_INPUT:" + f.id, "请检查" + f.label);
        return [f.id, value];
      }),
    ),
  );
}
export function createTemplateCatalog(items: Template[]): Catalog {
  const entries = new Map<string, Template>();
  for (const item of items) {
    const m = freeze(structuredClone(item.manifest));
    if (
      !m.id ||
      entries.has(m.id) ||
      !m.version ||
      (!item.game && !item.scene) ||
      !!m.entries.game !== !!item.game ||
      !!m.entries.scene !== !!item.scene
    )
      throw new TemplateError(
        "BAD_TEMPLATE",
        "模板入口声明无效或重复 · " + m.id,
      );
    for (const fields of [
      m.inputs,
      m.assets,
      m.entries.scene?.bindings ?? [],
      m.openings ?? [],
    ]) {
      if (
        fields.some((f) => !f.id) ||
        new Set(fields.map((f) => f.id)).size !== fields.length
      )
        throw new TemplateError("DUPLICATE_FIELD", "模板字段重复 · " + m.title);
    }
    const standard = normalize(m, {});
    for (const [i, entry] of (m.openings ?? []).entries()) {
      const values = normalize(m, entry.inputs);
      if (
        !entry.title.trim() ||
        (i === 0 && m.inputs.some((f) => values[f.id] !== standard[f.id]))
      )
        throw new TemplateError(
          "BAD_OPENING",
          "首个玩法版本应使用默认开局，版本名称不能为空",
        );
    }
    entries.set(m.id, { ...item, manifest: m });
  }
  function lookup(id: string) {
    const t = entries.get(id);
    if (!t) throw new TemplateError("UNKNOWN_TEMPLATE", "模板已不可用");
    return t;
  }
  return {
    list(kind) {
      return [...entries.values()]
        .filter((t) => !kind || !!t[kind])
        .map((x) => x.manifest);
    },
    get(id) {
      return lookup(id).manifest;
    },
    openingAdvice(id, inputs) {
      const t = lookup(id);
      const normalized = normalize(t.manifest, inputs);
      return t.advise?.(normalized);
    },
    game(id, v = {}, seed) {
      const t = lookup(id);
      if (!t.game) throw new TemplateError("NO_GAME", "该模板只能作为场景插入");
      const out = t.game.build({
        kind: "game",
        inputs: normalize(t.manifest, v),
        seed,
      });
      if (out.kind !== "game" || !out.game)
        throw new TemplateError("WRONG_OUTPUT", "游戏入口返回了错误的内容");
      return structuredClone(out);
    },
    scene(id, target, v = {}, seed) {
      const t = lookup(id);
      if (!t.scene) throw new TemplateError("NO_SCENE", "该模板不能插入为场景");
      for (const f of t.manifest.entries.scene?.bindings ?? []) {
        const binding = target.bindings[f.id];
        if (!binding && !f.required) continue;
        if (
          !binding?.id ||
          binding.ref !== f.kind ||
          binding.id === target.sceneId
        )
          throw new TemplateError(
            "RETURN_REQUIRED",
            "请选择其他场景作为" + f.label,
          );
      }
      const out = t.scene.build({
        ...freeze(structuredClone(target)),
        kind: "scene",
        inputs: normalize(t.manifest, v),
        seed,
      });
      if (out.kind !== "scene" || out.scene.id !== target.sceneId)
        throw new TemplateError("WRONG_OUTPUT", "场景入口与预留标识不一致");
      return structuredClone(out);
    },
  };
}
