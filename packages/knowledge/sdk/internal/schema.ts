import { KnowledgeError } from "../errors.js";
import type { KnowledgeJsonValue, KnowledgeMetadata } from "../contracts.js";
import type {
  ConfigurationSchema,
  ConfigurationField,
  KnowledgeProviderDescriptor,
} from "../provider.js";
import { copyJson, freeze, isRecord } from "./validation.js";

function invalid(path: string): never {
  throw new KnowledgeError({
    code: "INVALID_ARGUMENT",
    message: "Invalid provider configuration at " + path,
  });
}

// JSON Schema subset shared with the settings form. No dynamic code or remote references.
function parse(
  field: ConfigurationField,
  value: unknown,
  path: string,
  isDefault = false,
): KnowledgeJsonValue {
  if (isDefault && field.writeOnly) invalid("schema.secret");
  switch (field.type) {
    case "object": {
      if (!isRecord(value)) invalid(path);
      const result: Record<string, KnowledgeJsonValue> = {};
      for (const name of Object.keys(value)) {
        if (!Object.hasOwn(field.properties, name)) invalid(path + ".fields");
      }
      for (const [name, rule] of Object.entries(field.properties)) {
        const item = Object.hasOwn(value, name) ? value[name] : rule.default;
        if (item !== undefined)
          result[name] = parse(rule, item, path + "." + name, isDefault);
        else if (field.required?.includes(name)) invalid(path + "." + name);
      }
      return result;
    }
    case "array":
      if (!Array.isArray(value) || value.length < (field.minItems ?? 0))
        invalid(path);
      return value.map((entry, i) =>
        parse(field.items, entry, path + "[" + i + "]", isDefault),
      );
    case "boolean":
      if (typeof value !== "boolean") invalid(path);
      return value;
    case "integer":
    case "number":
      if (
        typeof value !== "number" ||
        !Number.isFinite(value) ||
        (field.type === "integer" && !Number.isSafeInteger(value)) ||
        value < (field.minimum ?? -Infinity) ||
        value > (field.maximum ?? Infinity)
      )
        invalid(path);
      return value;
    case "string":
      if (
        typeof value !== "string" ||
        (field.minLength && value.trim().length < field.minLength) ||
        (field.enum && !field.enum.includes(value))
      )
        invalid(path);
      if (field.format === "uri") {
        let url: URL;
        try {
          url = new URL(value);
        } catch {
          invalid(path);
        }
        if (
          !["https:", "http:"].includes(url.protocol) ||
          url.username ||
          url.password ||
          url.search ||
          url.hash
        )
          invalid(path);
      }
      return value;
    default:
      return invalid(path);
  }
}

function checkSchema(field: ConfigurationField): void {
  if (!field || typeof field !== "object" || Array.isArray(field))
    invalid("schema");
  const common = ["type", "title", "description", "writeOnly", "default"];
  function fields(...names: string[]) {
    if (
      Object.keys(field).some(
        (key) => !common.includes(key) && !names.includes(key),
      )
    )
      invalid("schema.fields");
  }
  if (
    (field.title !== undefined && typeof field.title !== "string") ||
    (field.description !== undefined &&
      typeof field.description !== "string") ||
    (field.writeOnly !== undefined && typeof field.writeOnly !== "boolean")
  )
    invalid("schema");
  if (field.type === "object") {
    fields("properties", "additionalProperties", "required");
    if (
      !isRecord(field.properties) ||
      field.additionalProperties !== false ||
      (field.required !== undefined &&
        (!Array.isArray(field.required) ||
          field.required.some(
            (name) =>
              typeof name !== "string" ||
              !Object.hasOwn(field.properties, name),
          )))
    )
      invalid("schema.properties");
    for (const [name, child] of Object.entries(field.properties)) {
      if (
        !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(name) ||
        ["constructor", "prototype"].includes(name)
      )
        invalid("schema.property");
      checkSchema(child);
    }
  } else if (field.type === "array") {
    fields("items", "minItems");
    if (
      field.minItems !== undefined &&
      (!Number.isSafeInteger(field.minItems) || field.minItems < 0)
    )
      invalid("schema.minItems");
    checkSchema(field.items);
  } else if (field.type === "string") {
    fields("enum", "minLength", "format");
    if (
      field.enum !== undefined &&
      (!Array.isArray(field.enum) ||
        !field.enum.length ||
        field.enum.some((v) => typeof v !== "string"))
    )
      invalid("schema.enum");
    if (
      field.minLength !== undefined &&
      (!Number.isSafeInteger(field.minLength) || field.minLength < 0)
    )
      invalid("schema.minLength");
    if (
      field.format !== undefined &&
      field.format !== "uri" &&
      field.format !== "directory"
    )
      invalid("schema.format");
  } else if (field.type === "integer" || field.type === "number") {
    fields("minimum", "maximum");
    if (
      (field.minimum !== undefined && !Number.isFinite(field.minimum)) ||
      (field.maximum !== undefined && !Number.isFinite(field.maximum)) ||
      (field.minimum ?? -Infinity) > (field.maximum ?? Infinity)
    )
      invalid("schema.range");
  } else if (field.type === "boolean") fields();
  else invalid("schema.type");
  if (field.default !== undefined) {
    parse(field, field.default, "schema.default", true);
  }
}
export function validate(
  schema: ConfigurationSchema,
  config: unknown,
): KnowledgeMetadata {
  return freeze(
    parse(schema, copyJson(config, "INVALID_ARGUMENT"), "config"),
  ) as KnowledgeMetadata;
}

/** Validate and snapshot just the public portion of a service registration. */
export function parseProviderDescriptor(
  input: KnowledgeProviderDescriptor,
): KnowledgeProviderDescriptor {
  const { id, name, description, configSchema } = input ?? {};
  if (
    typeof id !== "string" ||
    !/^[a-z][a-z0-9]*(?:[._-][a-z0-9]+)*$/.test(id) ||
    typeof name !== "string" ||
    !name.trim() ||
    (description !== undefined && typeof description !== "string") ||
    configSchema?.type !== "object"
  )
    invalid("provider");
  const descriptor = freeze(
    copyJson(
      { id, name, configSchema, ...(description ? { description } : {}) },
      "INVALID_ARGUMENT",
    ),
  ) as KnowledgeProviderDescriptor;
  checkSchema(descriptor.configSchema);
  return descriptor;
}
