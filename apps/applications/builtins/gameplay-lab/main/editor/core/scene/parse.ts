import type { BehaviorRegistry } from "../behaviors/registry";
import { resolveRule } from "../behaviors/resolve";
import { canContain, type ComponentRegistry } from "../components/registry";
import {
  acceptsFieldValue,
  defaults,
  type Field,
  type NumberAttribute,
  type RulePart,
  type Scene,
  type SceneNode,
  type Values,
} from "./model";
import { referenceTargets } from "./references";

interface SceneRegistries {
  components: ComponentRegistry;
  behaviors: BehaviorRegistry;
}

export type SceneParseMode = "draft" | "play";

export type SceneParseResult =
  { ok: true; scene: Scene } | { ok: false; path: string; message: string };

class SceneParseError extends Error {
  constructor(
    readonly path: string,
    message: string,
  ) {
    super(message);
  }
}

function fail(path: string, message: string): never {
  throw new SceneParseError(path, message);
}

function object(value: unknown, path: string): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    fail(path, "应为对象。");
  }
  return value as Record<string, unknown>;
}

function text(value: unknown, path: string) {
  if (typeof value !== "string") fail(path, "应为文本。");
  return value;
}

function identifier(value: unknown, path: string) {
  const id = text(value, path);
  if (!id) fail(path, "标识不能为空。");
  return id;
}

function finiteNumber(value: unknown, path: string) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(path, "应为有限数值。");
  }
  return value;
}

function list<T>(
  value: unknown,
  path: string,
  read: (item: unknown, path: string) => T,
) {
  if (!Array.isArray(value)) fail(path, "应为数组。");
  return Array.from(value, (item, index) => read(item, `${path}[${index}]`));
}

function values(value: unknown, path: string): Values {
  return Object.fromEntries(
    Object.entries(object(value, path)).map(([key, item]) => {
      if (typeof item === "string" || typeof item === "boolean")
        return [key, item];
      return [key, finiteNumber(item, `${path}.${key}`)];
    }),
  );
}

function readPart(value: unknown, path: string): RulePart {
  const raw = object(value, path);
  return {
    type: identifier(raw.type, `${path}.type`),
    props: values(raw.props, `${path}.props`),
  };
}

function readAttribute(value: unknown, path: string): NumberAttribute {
  const raw = object(value, path);
  const min = finiteNumber(raw.min, `${path}.min`);
  const max = finiteNumber(raw.max, `${path}.max`);
  if (min > max) fail(path, "数值下限应小于或等于上限。");
  return {
    id: identifier(raw.id, `${path}.id`),
    label: text(raw.label, `${path}.label`),
    initial: finiteNumber(raw.initial, `${path}.initial`),
    min,
    max,
  };
}

function readScene(
  input: unknown,
  { components, behaviors }: SceneRegistries,
  mode: SceneParseMode,
): Scene {
  const raw = object(input, "$");
  if (raw.version !== 1) fail("$.version", "不支持的场景版本。");
  const attributeIds = new Set<string>();
  const attributes = list(raw.attributes, "$.attributes", (value, path) => {
    const attribute = readAttribute(value, path);
    if (attributeIds.has(attribute.id))
      fail(`${path}.id`, "数值属性标识重复。");
    attributeIds.add(attribute.id);
    return attribute;
  });
  const nodes = new Map<
    string,
    { node: SceneNode; path: string; fields: readonly Field[] }
  >();

  function readNode(
    value: unknown,
    path: string,
    parentType?: string,
  ): SceneNode {
    const rawNode = object(value, path);
    const id = identifier(rawNode.id, `${path}.id`);
    if (nodes.has(id)) fail(`${path}.id`, "节点标识重复。");
    const type = identifier(rawNode.type, `${path}.type`);
    const definition = components.components[type];
    if (!definition) fail(`${path}.type`, `未注册的组件类型：${type}`);
    if (parentType === undefined && type !== components.rootType) {
      fail(`${path}.type`, `根节点应为 ${components.rootType}。`);
    }
    if (parentType !== undefined && !canContain(parentType, type, components)) {
      fail(`${path}.type`, `${parentType} 无法包含 ${type}。`);
    }

    const fields = definition.fields;
    const props = {
      ...defaults(fields),
      ...values(rawNode.props, `${path}.props`),
    };
    const attributes = Object.fromEntries(
      Object.entries(object(rawNode.attributes, `${path}.attributes`)).map(
        ([key, value]) => {
          const attributePath = `${path}.attributes.${key}`;
          if (!attributeIds.has(key)) fail(attributePath, "未定义的数值属性。");
          return [key, finiteNumber(value, attributePath)];
        },
      ),
    );
    const ruleIds = new Set<string>();
    const rules = list(
      rawNode.behaviors,
      `${path}.behaviors`,
      (value, rulePath) => {
        const rule = object(value, rulePath);
        const id = identifier(rule.id, `${rulePath}.id`);
        if (ruleIds.has(id)) fail(`${rulePath}.id`, "同一节点的规则标识重复。");
        ruleIds.add(id);
        return {
          id,
          event: readPart(rule.event, `${rulePath}.event`),
          conditions: list(rule.conditions, `${rulePath}.conditions`, readPart),
          action: readPart(rule.action, `${rulePath}.action`),
        };
      },
    );
    const node: SceneNode = {
      id,
      type,
      name: text(rawNode.name, `${path}.name`),
      props,
      attributes,
      behaviors: rules,
      children: [],
    };
    nodes.set(id, { node, path, fields });
    node.children = list(
      rawNode.children,
      `${path}.children`,
      (child, childPath) => readNode(child, childPath, type),
    );
    return node;
  }

  const scene: Scene = {
    version: 1,
    attributes,
    root: readNode(raw.root, "$.root"),
  };
  for (const { node, path, fields } of nodes.values()) {
    function validateFields(
      definitions: readonly Field[],
      props: Readonly<Values>,
      propsPath: string,
    ) {
      for (const field of definitions) {
        const value = props[field.key] ?? field.default;
        const fieldPath = `${propsPath}.${field.key}`;
        if (!acceptsFieldValue(field, value))
          fail(fieldPath, "字段值不符合定义。");
        if (mode === "draft" || typeof value !== "string" || value === "")
          continue;
        if (
          field.type === "reference" &&
          !referenceTargets(scene, node, field).some(({ id }) => id === value)
        ) {
          fail(fieldPath, `找不到符合范围和类型要求的节点：${value}`);
        }
        if (field.type === "attribute" && !attributeIds.has(value)) {
          fail(fieldPath, `找不到数值属性：${value}`);
        }
        if (
          field.type === "property" &&
          !fields.some(
            ({ key, type }) => key === value && type === field.valueType,
          )
        ) {
          fail(fieldPath, `找不到符合类型要求的节点字段：${value}`);
        }
      }
    }

    validateFields(fields, node.props, `${path}.props`);
    node.behaviors.forEach((rule, i) => {
      const rulePath = `${path}.behaviors[${i}]`;
      const resolved = resolveRule(rule, behaviors);
      if (!resolved) fail(rulePath, "行为未注册或参数不符合定义。");
      validateFields(
        resolved.event.definition.fields,
        resolved.event.props,
        `${rulePath}.event.props`,
      );
      resolved.conditions.forEach(({ definition, props }, index) =>
        validateFields(
          definition.fields,
          props,
          `${rulePath}.conditions[${index}].props`,
        ),
      );
      validateFields(
        resolved.action.definition.fields,
        resolved.action.props,
        `${rulePath}.action.props`,
      );
    });
  }
  return scene;
}

export function parseScene(
  raw: unknown,
  registries: SceneRegistries,
  mode: SceneParseMode = "play",
): SceneParseResult {
  let input = raw;
  if (typeof raw === "string") {
    try {
      input = JSON.parse(raw);
    } catch {
      return { ok: false, path: "$", message: "场景文件不是有效的 JSON。" };
    }
  }
  try {
    return { ok: true, scene: readScene(input, registries, mode) };
  } catch (error) {
    if (error instanceof SceneParseError) {
      return { ok: false, path: error.path, message: error.message };
    }
    throw error;
  }
}
