import { dereference, Validator, type Schema } from "@cfworker/json-schema";
import type {
  StructureDeclaration,
  StructureRef,
  StructureRegistry,
} from "./contracts";
import {
  cloneJson,
  isJsonValue,
  JSON_SCHEMA_DIALECT,
  structureDeclarationSchema,
  validateStructureData,
} from "./schema";

export type {
  JsonObject,
  JsonValue,
  StructureDeclaration,
  StructureIssue,
  StructureRef,
  StructureRegistry,
} from "./contracts";
export { JSON_SCHEMA_DIALECT } from "./schema";

export function structureSchemaId({ id, version }: StructureRef): string {
  return `https://mewvis.local/schemas/gameplay/${id}/${version}`;
}

const declarationValidator = new Validator(
  structureDeclarationSchema,
  "2020-12",
);

/** Registers a complete set together, so references can point forward. */
export function createStructureRegistry(
  declarations: readonly StructureDeclaration[],
): StructureRegistry {
  const entries = new Map<string, StructureDeclaration>();
  const schemas: Record<string, Schema | boolean> = Object.create(null);
  for (const declaration of declarations) {
    if (!isJsonValue(declaration)) throw new Error("结构声明须为 JSON 数据。");
    const checked = declarationValidator.validate(declaration);
    if (!checked.valid) {
      const detail = checked.errors.at(-1)!;
      throw new Error(
        `结构声明无效（${detail.instanceLocation}）：${detail.error}`,
      );
    }
    const entry = cloneJson(declaration);
    const id = structureSchemaId(entry);
    if (entries.has(id))
      throw new Error(`结构已注册：${entry.id}@${entry.version}`);
    if (entry.dataSchema.$id !== undefined && entry.dataSchema.$id !== id)
      throw new Error(`结构的 $id 须与注册标识匹配：${id}`);
    entry.dataSchema.$id = id;
    entry.dataSchema.$schema = JSON_SCHEMA_DIALECT;
    dereference(entry.dataSchema, schemas);
    entries.set(id, entry);
  }

  // Only references and combinators can recurse without reading a child value.
  // Check every indexed node, including definitions unused by current defaults.
  const checking = new Set<Schema>();
  const checked = new Set<Schema>();
  function checkNode(schema: Schema | boolean, uri: string): void {
    if (typeof schema === "boolean" || checked.has(schema)) return;
    if (checking.has(schema))
      throw new Error(`结构引用循环未进入子字段：${uri}`);
    checking.add(schema);
    if (schema.pattern !== undefined) new RegExp(schema.pattern, "u");
    if (schema.$ref !== undefined) {
      // Use the same normalized reference URI the validator resolves at runtime.
      const target = schema.__absolute_ref__ ?? schema.$ref;
      if (schemas[target] === undefined)
        throw new Error(`结构引用无法解析：${schema.$ref}（${uri}）`);
      checkNode(schemas[target], target);
    }
    for (const child of [
      ...(schema.allOf ?? []),
      ...(schema.anyOf ?? []),
      ...(schema.oneOf ?? []),
    ])
      checkNode(child, uri);
    checking.delete(schema);
    checked.add(schema);
  }
  for (const [uri, schema] of Object.entries(schemas)) {
    if (
      typeof schema !== "boolean" &&
      !entries.has(uri) &&
      (schema.$id !== undefined || schema.$schema !== undefined)
    )
      throw new Error(`$id 和 $schema 只在结构根处声明：${uri}`);
    checkNode(schema, uri);
  }

  for (const entry of entries.values()) {
    if (entry.defaults === undefined) continue;
    const issues = validateStructureData(
      entry.defaults,
      entry.dataSchema,
      schemas,
    );
    if (issues.length)
      throw new Error(
        `结构 ${entry.id}@${entry.version} 的初始数据无效（${issues.at(-1)!.path || "/"}）：${issues.at(-1)!.message}`,
      );
  }

  return {
    get(ref) {
      const entry = entries.get(structureSchemaId(ref));
      return entry && cloneJson(entry);
    },
    validate(ref, data) {
      const entry = entries.get(structureSchemaId(ref));
      if (!entry)
        return [
          {
            path: "",
            keyword: "structure",
            message: `未注册的结构：${ref.id}@${ref.version}`,
          },
        ];
      if (!isJsonValue(data))
        return [
          { path: "", keyword: "json", message: "校验输入须为 JSON 数据。" },
        ];
      return validateStructureData(data, entry.dataSchema, schemas);
    },
  };
}
