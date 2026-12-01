import { validate, type Schema } from "@cfworker/json-schema";
import type { JsonValue, StructureIssue } from "./contracts";

export const JSON_SCHEMA_DIALECT =
  "https://json-schema.org/draft/2020-12/schema";

const schemaRef = { $ref: "#/$defs/schema" };
const schemaList = { type: "array", minItems: 1, items: schemaRef };
const size = { type: "integer", minimum: 0 };
const instanceTypes = [
  "object",
  "array",
  "string",
  "integer",
  "number",
  "boolean",
  "null",
];

// Keep the supported vocabulary explicit so an unsupported constraint fails at
// registration instead of silently appearing to work in the validator.
export const structureDeclarationSchema: Schema = {
  $schema: JSON_SCHEMA_DIALECT,
  type: "object",
  properties: {
    id: { type: "string", pattern: "^[a-zA-Z0-9_-]{1,100}$" },
    version: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
    dataSchema: { ...schemaRef, type: "object" },
    uiSchema: { type: "object" },
    defaults: true,
  },
  required: ["id", "version", "dataSchema"],
  additionalProperties: false,
  $defs: {
    schema: {
      type: ["object", "boolean"],
      properties: {
        $schema: { const: JSON_SCHEMA_DIALECT },
        $id: { type: "string" },
        $ref: { type: "string", minLength: 1 },
        $defs: { type: "object", additionalProperties: schemaRef },
        type: {
          anyOf: [
            { enum: instanceTypes },
            {
              type: "array",
              minItems: 1,
              uniqueItems: true,
              items: { enum: instanceTypes },
            },
          ],
        },
        title: { type: "string" },
        description: { type: "string" },
        default: true,
        const: true,
        enum: { type: "array", minItems: 1, uniqueItems: true },
        properties: { type: "object", additionalProperties: schemaRef },
        required: {
          type: "array",
          uniqueItems: true,
          items: { type: "string" },
        },
        additionalProperties: schemaRef,
        items: schemaRef,
        minItems: size,
        maxItems: size,
        uniqueItems: { type: "boolean" },
        minLength: size,
        maxLength: size,
        pattern: { type: "string" },
        minimum: { type: "number" },
        maximum: { type: "number" },
        allOf: schemaList,
        anyOf: schemaList,
        oneOf: schemaList,
      },
      additionalProperties: false,
    },
  },
};

export function isJsonValue(
  value: unknown,
  parents = new Set<object>(),
): value is JsonValue {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return true;
  if (typeof value === "number") return Number.isFinite(value);
  if (typeof value !== "object" || parents.has(value)) return false;
  const array = Array.isArray(value);
  const prototype: unknown = Object.getPrototypeOf(value);
  if (!array && prototype !== Object.prototype && prototype !== null)
    return false;
  parents.add(value);
  const values = array ? value : Object.values(value);
  for (const child of values) {
    if (!isJsonValue(child, parents)) return false;
  }
  parents.delete(value);
  return true;
}

export function validateStructureData(
  data: JsonValue,
  schema: Schema,
  schemas: Record<string, Schema | boolean>,
): StructureIssue[] {
  const { errors } = validate(data, schema, "2020-12", schemas, false);
  return errors.map(({ instanceLocation, error, keyword }) => ({
    path: decodeURIComponent(instanceLocation.slice(1)),
    keyword,
    message: error,
  }));
}

export function cloneJson<T>(value: T): T {
  // Repeated JavaScript references become independent nodes, as in a JSON file.
  return JSON.parse(JSON.stringify(value)) as T;
}
