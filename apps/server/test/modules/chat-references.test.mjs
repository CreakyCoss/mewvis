import assert from "node:assert/strict";
import test from "node:test";
import { validateReferences } from "@mewvis/plugin-sdk/references";
import { ChatReferences } from "../../dist/modules/plugin-services/chat-references.js";
import { Serial } from "../../dist/shared/serial.js";

const text = { type: "string" };
const rows = {
  type: "array",
  items: { type: "object", properties: { id: text, name: text } },
};
const lookup = (name, properties, output) => ({
  name,
  risk: "low",
  input: { type: "object", properties, required: Object.keys(properties) },
  output,
  audience: ["host-chat"],
});
const folders = { ...lookup("folders", {}, rows), resultKey: "rows" };
const notes = lookup(
  "notes",
  { folderId: text },
  { type: "object", properties: { items: rows } },
);
const read = {
  ...lookup("read", { noteId: text }, { type: "object" }),
  resource: "noteId",
};
const reference = {
  id: "note",
  label: "笔记",
  keywords: ["notes"],
  services: ["read"],
  levels: [
    { label: "目录", method: "folders", value: "id", title: "name" },
    {
      label: "文档",
      method: "notes",
      parentField: "folderId",
      collection: "items",
      value: "id",
      title: "name",
    },
  ],
};
const methods = [folders, notes, read];
const item = { pluginId: "@test/notes", referenceId: "note" };

test("selector metadata cannot expose private, high-risk or unscoped services", () => {
  assert.throws(
    () =>
      validateReferences(
        [reference],
        [folders, notes, { ...read, audience: ["application"] }],
      ),
    /宿主对话/,
  );
  assert.throws(
    () =>
      validateReferences(
        [reference],
        [{ ...folders, risk: "high" }, notes, read],
      ),
    /低风险/,
  );
  assert.throws(
    () =>
      validateReferences(
        [reference],
        [folders, notes, { ...read, resource: undefined }],
      ),
    /资源字段/,
  );
  assert.throws(
    () =>
      validateReferences([{ ...reference, services: ["folders"] }], methods),
    /资源字段/,
  );
});

test("nested choices are checked against their current parent and are never exposed as tools", async () => {
  const app = {
    id: item.pluginId,
    name: "Notes",
    references: validateReferences([reference], methods),
  };
  const calls = [];
  let enabled = true;
  const catalog = async () => [
    { app, chat: enabled ? methods : [folders, read] },
  ];
  const tools = (_scope, _app, list, signal, choice) =>
    list.map((method) => ({
      schema: { name: method.name },
      choice,
      active: () => !signal.aborted,
      execute: async (args) => {
        calls.push([method.name, args]);
        if (method === folders)
          return {
            rows: [
              { id: "a", name: "甲" },
              { id: "b", name: "乙" },
            ],
          };
        if (method === notes)
          return {
            items: [
              { id: args.folderId + "1", name: "记录", private: "secret" },
            ],
          };
        throw new Error("unexpected read");
      },
    }));
  const chat = new ChatReferences({ catalog, tools }, new Serial());
  assert.deepEqual((await chat.list())[0].levels, ["目录", "文档"]);
  assert.equal(calls.length, 0);
  assert.deepEqual(
    await chat.search({ ...item, resourceIds: ["b"], query: "记" }),
    [{ id: "b1", label: "记录" }],
  );
  assert.deepEqual(calls, [
    ["folders", {}],
    ["notes", { folderId: "b" }],
  ]);
  const select = (resourceIds) =>
    chat.submit("test", [{ ...item, resourceIds }], (methods) => methods);
  await assert.rejects(select(["a"]), { code: "PERMISSION_DENIED" });
  await assert.rejects(select(["a", "b1"]), { code: "PERMISSION_DENIED" });
  const [tool] = await select(["a", "a1"]);
  assert.equal(tool.schema.name, "read");
  assert.equal(tool.choice.id, "a1");
  await select(["b", "b1"]);
  assert.equal(tool.active(), false);
  enabled = false;
  assert.deepEqual(await chat.list(), []);
  await assert.rejects(select(["a", "a1"]), { code: "PERMISSION_DENIED" });
  chat.close();
});
