import {
  isObject,
  type Diagnostic,
  type Game,
  type Path,
  type Scene,
} from "../../protocol";
import schema from "../../protocol/game.schema.json";

export function blankScene(id = "start", name = "第一关"): Scene {
  return {
    id,
    name,
    parameters: [],
    attributes: [],
    root: { id: "root", type: "core.root", name: "场景" },
    rules: [],
  };
}
export function createBlank({
  title = "我的游戏",
}: { title?: string } = {}): Game {
  return {
    format: "mewvis.game",
    version: 1,
    title: title.trim() || "我的游戏",
    requires: { core: 1 },
    entrySceneId: "start",
    parameters: [],
    globals: [],
    attributes: [],
    prototypes: [],
    scenes: [blankScene()],
  };
}
export function diagnostic(
  code: string,
  message: string,
  path: Path = [],
  blocks: Diagnostic["blocks"] = ["commit", "play", "save"],
): Diagnostic {
  return {
    code,
    message,
    path,
    blocks,
    severity: blocks.length ? "error" : "warning",
  };
}
export class Problem extends Error {
  constructor(
    public code: string,
    message: string,
    public path: Path = [],
  ) {
    super(message);
  }
}
export function requireValue<T>(
  value: T | undefined | null,
  message = "找不到对应的对象",
  code = "MISSING_TARGET",
): T {
  if (value == null) throw new Problem(code, message);
  return value;
}
export function problemOf(e: unknown) {
  return e instanceof Problem
    ? diagnostic(e.code, e.message, e.path)
    : diagnostic(
        "INVALID_INPUT",
        e instanceof Error ? e.message : "无法读取输入",
      );
}

// Only the vocabulary used in the bundled schema is interpreted. No eval or code in project files.
type Schema = {
  $ref?: string;
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  pattern?: string;
  minLength?: number;
  minimum?: number;
  maximum?: number;
  items?: Schema;
  minItems?: number;
  uniqueItems?: boolean;
  required?: string[];
  properties?: Record<string, Schema>;
  propertyNames?: Schema;
  additionalProperties?: false | Schema;
  anyOf?: Schema[];
  oneOf?: Schema[];
  allOf?: Schema[];
  not?: Schema;
};
const defs: Record<string, Schema> = schema.$defs as unknown as Record<
  string,
  Schema
>;
const patterns = new Map<string, RegExp>();
function check(
  def: Schema,
  value: unknown,
  path: Path,
  depth = 0,
): Path | undefined {
  if (depth > 180) return path;
  if (def.$ref) return check(defs[def.$ref.slice(8)], value, path, depth + 1);
  if (
    (def.const !== undefined && def.const !== value) ||
    (def.enum && !def.enum.includes(value))
  )
    return path;
  if (def.type) {
    const type = Array.isArray(value)
      ? "array"
      : value === null
        ? "null"
        : typeof value;
    const valid =
      def.type === "integer"
        ? Number.isSafeInteger(value)
        : Array.isArray(def.type)
          ? def.type.includes(type)
          : def.type === type;
    if (!valid) return path;
  }
  if (
    typeof value === "number" &&
    (!Number.isFinite(value) ||
      value < (def.minimum ?? -Infinity) ||
      value > (def.maximum ?? Infinity))
  )
    return path;
  if (typeof value === "string") {
    if (value.length < (def.minLength ?? 0)) return path;
    if (def.pattern) {
      const pattern = patterns.get(def.pattern) ?? new RegExp(def.pattern);
      patterns.set(def.pattern, pattern);
      if (!pattern.test(value)) return path;
    }
  }
  if (Array.isArray(value) && def.items) {
    if (
      value.length < (def.minItems ?? 0) ||
      (def.uniqueItems && new Set(value).size !== value.length)
    )
      return path;
    for (const [i, v] of value.entries()) {
      const bad = check(def.items, v, [...path, i], depth + 1);
      if (bad) return bad;
    }
  }
  if (isObject(value)) {
    for (const key of def.required ?? [])
      if (!Object.hasOwn(value, key)) return [...path, key];
    for (const key of Object.keys(value)) {
      const next = [...path, key];
      if (def.propertyNames && check(def.propertyNames, key, next, depth + 1))
        return next;
      const field =
        def.properties && Object.hasOwn(def.properties, key)
          ? def.properties[key]
          : def.additionalProperties;
      if (field === false) return next;
      if (field) {
        const bad = check(field, value[key], next, depth + 1);
        if (bad) return bad;
      }
    }
  }
  const test = (s: Schema) => check(s, value, path, depth + 1) === undefined;
  if (
    (def.not && test(def.not)) ||
    (def.oneOf && def.oneOf.filter(test).length !== 1) ||
    (def.allOf && !def.allOf.every(test))
  )
    return path;
  if (def.anyOf) {
    let best = path;
    for (const choice of def.anyOf) {
      const error = check(choice, value, path, depth + 1);
      if (!error) return;
      if (error.length > best.length) best = error;
    }
    return best;
  }
}
export function shape(value: unknown): Diagnostic | undefined {
  const path = check(defs.Game, value, []);
  if (path)
    return diagnostic(
      "INVALID_DOCUMENT",
      "游戏结构不符合 v1 协议 · " + (path.join(".") || "根"),
      path,
    );
}
export function readDocument(input: unknown) {
  const value = structuredClone(input);
  const notes: Diagnostic[] = [];
  // Layout metadata is optional. Never silently write back a lossy read.
  if (isObject(value)) {
    const isolate = (v: unknown, path: Path) => {
      if (
        isObject(v) &&
        Object.hasOwn(v, "authoring") &&
        check(defs.Authoring, v.authoring, [])
      ) {
        delete v.authoring;
        notes.push(
          diagnostic(
            "INVALID_HINTS",
            "编辑提示损坏，已隔离显示。原文件只读",
            [...path, "authoring"],
            ["save"],
          ),
        );
      }
    };
    isolate(value, []);
    if (Array.isArray(value.scenes))
      value.scenes.forEach((s, i) => isolate(s, ["scenes", i]));
  }
  const error = shape(value);
  if (error) throw new Problem(error.code, error.message, error.path);
  return { game: value as Game, notes };
}
