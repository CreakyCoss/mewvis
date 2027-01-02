import test from "node:test";
import assert from "node:assert/strict";
import { createApplicationChatClient } from "../chat/index.js";
import { createApplicationToolClient } from "../tools/index.js";
import { defineSettings, defineTool, schema } from "../index.js";
import { RISK_LEVELS, isRiskLevel } from "@mewvis/chat-contracts";

test("shared risk levels are immutable and reject undeclared values", () => {
  assert.deepEqual(RISK_LEVELS, ["low", "medium", "high"]);
  assert.throws(() => RISK_LEVELS.push("critical"), TypeError);
  for (const level of RISK_LEVELS) assert.equal(isRiskLevel(level), true);
  for (const value of [undefined, null, "critical", {}, 0])
    assert.equal(isRiskLevel(value), false);
});

test("tool definitions require an explicit valid risk declaration", () => {
  for (const risk of [undefined, null, "safe", "LOW", 0])
    assert.throws(() => defineTool({ name: "fixture", risk }), /risk/);
  for (const risk of ["low", "medium", "high"])
    assert.equal(defineTool({ name: "fixture", risk }).risk, risk);
});

test("agent tool scope must be explicitly global or workspace when specified", () => {
  for (const scope of ["workspace", "global"])
    assert.equal(defineTool({ risk: "low", scope }).scope, scope);
  for (const scope of [null, false, "all", "Global", {}])
    assert.throws(() => defineTool({ risk: "low", scope }), /scope/);
});

test("tool catalog uses the authenticated chat transport with no workspace or writable grants", async () => {
  const calls = [];
  let enabled = true;
  const chat = createApplicationChatClient({
    request: async (request) => {
      calls.push(request);
      return [
        {
          name: "read",
          label: "读取",
          description: "",
          source: "host",
          enabled,
        },
      ];
    },
    subscribe: () => () => {},
  });
  const client = createApplicationToolClient(chat);
  assert.equal((await client.list())[0].enabled, true);
  enabled = false;
  assert.equal((await client.list())[0].enabled, false);
  assert.deepEqual(calls, [{ method: "tools" }, { method: "tools" }]);
  assert.deepEqual(Object.keys(client), ["list"]);
  chat.dispose();
  assert.throws(() => client.list(), /已关闭/);
  assert.throws(
    () =>
      defineSettings({
        namespace: "$mewvisHost",
        version: 1,
        schema: schema.object({}),
      }),
    /invalid settings namespace/,
  );
});
