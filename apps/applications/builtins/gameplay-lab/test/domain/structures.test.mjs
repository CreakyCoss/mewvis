import assert from "node:assert/strict";
import test from "node:test";
import { f } from "../helpers/domain.mjs";

const estate = {
  id: "estate",
  version: 1,
  dataSchema: {
    type: "object",
    properties: {
      rent: { type: "integer", minimum: 1, default: 12 },
      name: { type: "string", minLength: 1 },
    },
    required: ["rent", "name"],
    additionalProperties: false,
  },
  uiSchema: { type: "Control", scope: "#/properties/rent" },
  defaults: { name: "码头", rent: 12 },
};

test("registrations preserve optional UI and defaults as independent snapshots", () => {
  const authored = structuredClone(estate);
  const registry = f.createStructureRegistry([authored]);
  const entry = registry.get(estate);
  assert.equal(entry.dataSchema.$id, f.structureSchemaId(estate));
  assert.equal(entry.dataSchema.$schema, f.JSON_SCHEMA_DIALECT);
  assert.deepEqual(entry.uiSchema, estate.uiSchema);
  assert.deepEqual(entry.defaults, estate.defaults);
  assert.deepEqual(registry.validate(estate, entry.defaults), []);

  authored.dataSchema.properties.rent.minimum = 99;
  entry.defaults.rent = -1;
  entry.dataSchema.properties.rent.minimum = 90;
  assert.deepEqual(registry.get(estate).defaults, estate.defaults);
  assert.deepEqual(registry.validate(estate, estate.defaults), []);

  const withoutRent = { name: "码头" };
  assert.ok(
    registry
      .validate(estate, withoutRent)
      .some((i) => i.keyword === "required" && i.message.includes("rent")),
  );
  assert.deepEqual(withoutRent, { name: "码头" });
  assert.ok(
    registry
      .validate(estate, { name: "码头", rent: "12" })
      .some((i) => i.path === "/rent" && i.keyword === "type"),
  );
  assert.equal(registry.get({ id: "estate", version: 2 }), undefined);
  assert.equal(
    registry.validate({ id: "estate", version: 2 }, {}).at(0).keyword,
    "structure",
  );
});

test("custom structures can reference local definitions and an exact registered version", () => {
  const estate2 = structuredClone(estate);
  estate2.version = 2;
  estate2.dataSchema.properties.rent.minimum = 20;
  estate2.defaults.rent = 20;
  const board = {
    id: "board-example",
    version: 1,
    dataSchema: {
      type: "object",
      $defs: {
        estates: {
          type: "array",
          minItems: 1,
          items: { $ref: f.structureSchemaId(estate) },
        },
      },
      properties: {
        estates: { $ref: "#/$defs/estates" },
        startingCash: { type: "integer", minimum: 0 },
      },
      required: ["estates", "startingCash"],
    },
    defaults: { estates: [estate.defaults], startingCash: 100 },
  };
  const registry = f.createStructureRegistry([board, estate2, estate]);
  assert.deepEqual(registry.validate(board, board.defaults), []);
  assert.ok(
    registry
      .validate(estate2, estate.defaults)
      .some((i) => i.path === "/rent" && i.keyword === "minimum"),
  );
  const issues = registry.validate(board, {
    estates: [{ name: "码头", rent: 0 }],
    startingCash: -1,
  });
  assert.ok(
    issues.some((i) => i.path === "/estates/0/rent" && i.keyword === "minimum"),
  );
  assert.ok(
    issues.some((i) => i.path === "/startingCash" && i.keyword === "minimum"),
  );
});

test("registration rejects invalid schemas, references and initial data eagerly", () => {
  const register = (patch) =>
    f.createStructureRegistry([{ ...estate, ...patch }]);
  assert.throws(() => register({ version: 0 }), /结构声明无效/);
  assert.throws(() => f.createStructureRegistry([estate, estate]), /已注册/);
  assert.throws(
    () =>
      register({
        dataSchema: { type: "object", properties: { rent: { minimum: "1" } } },
      }),
    /结构声明无效/,
  );
  assert.throws(
    () => register({ dataSchema: { type: "object", minumum: 1 } }),
    /结构声明无效/,
  );
  assert.throws(
    () =>
      register({
        dataSchema: { $schema: "http://json-schema.org/draft-07/schema#" },
      }),
    /结构声明无效/,
  );
  assert.throws(
    () => register({ dataSchema: { $id: "https://example.invalid/wrong" } }),
    /注册标识/,
  );
  assert.throws(
    () =>
      register({
        dataSchema: {
          $defs: { unused: { $ref: "https://example.invalid/absent" } },
        },
      }),
    /引用无法解析/,
  );
  assert.throws(
    () => register({ dataSchema: { allOf: [{ $ref: "#" }] } }),
    /引用循环/,
  );
  assert.throws(
    () => register({ defaults: { name: "码头", rent: 0 } }),
    /初始数据无效.*\/rent/,
  );
  assert.throws(() => register({ uiSchema: [] }), /结构声明无效/);
});

test("the registry accepts recursive child structures and rejects non-JSON input", () => {
  const tree = {
    id: "tree",
    version: 1,
    dataSchema: {
      type: "object",
      properties: { children: { type: "array", items: { $ref: "#" } } },
    },
  };
  const registry = f.createStructureRegistry([tree]);
  assert.deepEqual(
    registry.validate(tree, { children: [{ children: [{}] }] }),
    [],
  );
  assert.ok(
    registry
      .validate(tree, { children: [false] })
      .some((i) => i.path === "/children/0" && i.keyword === "type"),
  );
  const cyclic = { children: [] };
  cyclic.children.push(cyclic);
  for (const value of [
    cyclic,
    new Date(),
    { children: [undefined] },
    { children: [Infinity] },
  ])
    assert.equal(registry.validate(tree, value).at(0).keyword, "json");
});
