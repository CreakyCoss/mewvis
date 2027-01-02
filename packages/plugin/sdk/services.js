const name = /^[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/;
const field = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const string = (v, max = 128) =>
  typeof v === "string" && v.trim().length > 0 && v.length <= max;
const identifier = (v) => string(v) && name.test(v);
const key = (v) =>
  string(v) && field.test(v) && v !== "constructor" && v !== "prototype";
const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const only = (v, fields) =>
  object(v) && Object.keys(v).every((k) => fields.includes(k));
const allowed = [
  "service",
  "major",
  "method",
  "name",
  "label",
  "description",
  "audience",
  "defaultEnabled",
  "risk",
  "instructions",
  "input",
  "output",
  "resource",
  "resultKey",
  "issues",
  "requiresReference",
  "limits",
];
const maxima = {
  maxInputBytes: 65536,
  maxOutputBytes: 524288,
  timeoutMs: 60000,
};

// The CLI and the trusted host check the same static metadata. Executable handlers
// stay in the application process and never enter the package manifest.
export function validateServices(methods) {
  if (!Array.isArray(methods) || !methods.length || methods.length > 64)
    throw new Error("services 必须声明 1 到 64 个只读方法");
  const ids = new Set();
  const names = new Set();
  for (const item of methods) {
    if (
      !only(item, allowed) ||
      !identifier(item.service) ||
      !identifier(item.method) ||
      !Number.isSafeInteger(item.major) ||
      item.major < 1 ||
      !key(item.name) ||
      !string(item.label, 80) ||
      !string(item.description, 512) ||
      (item.instructions !== undefined && !string(item.instructions, 2048)) ||
      !["low", "medium", "high"].includes(item.risk) ||
      (item.defaultEnabled !== undefined &&
        typeof item.defaultEnabled !== "boolean") ||
      !Array.isArray(item.audience) ||
      !item.audience.length ||
      new Set(item.audience).size !== item.audience.length ||
      !item.audience.every((v) => v === "application" || v === "host-chat") ||
      !object(item.input) ||
      item.input.type !== "object" ||
      item.input.additionalProperties !== false ||
      !object(item.output) ||
      !["array", "object"].includes(item.output.type) ||
      (item.output.type === "array" && !key(item.resultKey)) ||
      (item.output.type === "object" && item.resultKey !== undefined) ||
      (item.resource !== undefined &&
        (!key(item.resource) ||
          !Object.hasOwn(item.input.properties ?? {}, item.resource))) ||
      (item.limits !== undefined &&
        (!only(item.limits, Object.keys(maxima)) ||
          !Object.entries(item.limits).every(
            ([k, n]) => Number.isInteger(n) && n > 0 && n <= maxima[k],
          )))
    )
      throw new Error("对外能力声明、调用范围或方法约束无效");
    const id = `${item.service}@${item.major}/${item.method}`;
    if (ids.has(id) || names.has(item.name))
      throw new Error("对外能力方法或名称重复：" + id);
    ids.add(id);
    names.add(item.name);
    const issue = item.issues;
    if (
      issue !== undefined &&
      (!only(issue, ["collection", "field"]) ||
        !key(issue.collection) ||
        !key(issue.field) ||
        item.output.properties?.[issue.collection]?.items?.properties?.[
          issue.field
        ]?.type !== "string")
    )
      throw new Error("对外能力返回的引用字段无效");
  }
  for (const item of methods) {
    const ref = item.requiresReference;
    if (ref === undefined) continue;
    const source = methods.find((other) => other.name === ref?.from);
    if (
      !only(ref, ["from", "field"]) ||
      !key(ref.field) ||
      item.input.properties?.[ref.field]?.type !== "string" ||
      !source?.issues ||
      source === item ||
      source.requiresReference ||
      !item.audience.every((scope) => source.audience.includes(scope))
    )
      throw new Error("对外能力依赖的引用来源无效");
  }
  return methods;
}

export const defineServices = (methods) => validateServices(methods);
