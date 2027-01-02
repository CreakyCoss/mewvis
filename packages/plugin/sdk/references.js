const text = (s, max = 80) =>
  typeof s === "string" &&
  !!s.trim() &&
  s === s.trim() &&
  s.length <= max &&
  !/[\x00-\x1f]/.test(s);
const key = (s) =>
  text(s) &&
  /^[A-Za-z][\w-]*$/.test(s) &&
  !["constructor", "prototype"].includes(s);
const only = (obj, keys) =>
  obj &&
  typeof obj === "object" &&
  !Array.isArray(obj) &&
  Object.keys(obj).every((k) => keys.includes(k));
const array = (list, max) =>
  Array.isArray(list) && list.length > 0 && list.length <= max;
export function defineReferences(references) {
  if (!array(references, 32))
    throw new Error("references 必须声明 1 到 32 个引用入口");
  const ids = new Set();
  for (const item of references) {
    if (
      !only(item, [
        "id",
        "label",
        "description",
        "icon",
        "keywords",
        "services",
        "levels",
      ]) ||
      !key(item.id) ||
      ids.has(item.id) ||
      !text(item.label) ||
      /[\s/]/.test(item.label) ||
      (item.description !== undefined && !text(item.description, 256)) ||
      (item.icon !== undefined &&
        !["app", "rss", "book", "folder", "database"].includes(item.icon)) ||
      (item.keywords !== undefined &&
        (!array(item.keywords, 16) || !item.keywords.every((s) => text(s)))) ||
      !array(item.services, 64) ||
      !item.services.every(key) ||
      new Set(item.services).size !== item.services.length ||
      (item.levels !== undefined &&
        (!array(item.levels, 4) ||
          !item.levels.every(
            (level, i) =>
              only(level, [
                "label",
                "method",
                "value",
                "title",
                "collection",
                "parentField",
              ]) &&
              text(level.label) &&
              key(level.method) &&
              key(level.value) &&
              key(level.title) &&
              (level.collection === undefined || key(level.collection)) &&
              (i ? key(level.parentField) : level.parentField === undefined),
          )))
    )
      throw new Error("对话引用声明无效或标识重复");
    ids.add(item.id);
  }
  return references;
}
export function validateReferences(value, methods) {
  const entries = defineReferences(value);
  const lookup = (name) => {
    const method = methods.find((item) => item.name === name);
    if (!method?.audience.includes("host-chat"))
      throw new Error("引用只能绑定本插件向宿主对话开放的服务方法 " + name);
    return method;
  };
  for (const entry of entries) {
    for (const level of entry.levels ?? []) {
      const method = lookup(level.method);
      const rows = level.collection
        ? method.output.properties?.[level.collection]
        : method.output;
      const fields = rows?.items?.properties;
      if (
        method.requiresReference ||
        method.risk !== "low" ||
        rows?.type !== "array" ||
        fields?.[level.value]?.type !== "string" ||
        fields?.[level.title]?.type !== "string" ||
        (level.parentField &&
          method.input.properties?.[level.parentField]?.type !== "string") ||
        method.input.required?.some((field) => field !== level.parentField)
      )
        throw new Error("资源选择器需要可按上级 ID 查询的低风险只读列表");
    }
    for (const name of entry.services) {
      const method = lookup(name);
      if (method.requiresReference) {
        if (!entry.services.includes(method.requiresReference.from))
          throw new Error("引用必须同时包含资源来源方法");
      } else if (
        entry.levels &&
        (!method.resource ||
          method.input.properties?.[method.resource]?.type !== "string")
      ) {
        throw new Error("资源引用的服务必须声明资源字段或依赖已签发的引用");
      }
    }
  }
  return entries;
}
