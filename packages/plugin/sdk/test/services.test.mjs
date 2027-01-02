import assert from "node:assert/strict";
import { test } from "node:test";
import { once } from "node:events";
import { MessageChannel } from "node:worker_threads";
import { createApplicationServiceClient } from "../browser/index.js";

const method = { service: "fixture.items", major: 1, method: "read" };
function setup(t) {
  const { port1, port2 } = new MessageChannel();
  t.after(() => {
    port1.close();
    port2.close();
  });
  return {
    client: createApplicationServiceClient(port1),
    port: port2,
    receive: async () => (await once(port2, "message"))[0],
  };
}

test("the browser client correlates results and treats only true as support", async (t) => {
  const { client, port, receive } = setup(t);
  const supported = client.supports(method);
  const first = await receive();
  assert.equal(first.type, "supports");
  assert.deepEqual(first.request, method);
  const reading = client.read(method, { ref: "a" });
  const second = await receive();
  assert.equal(second.type, "read");
  assert.deepEqual(second.request, {
    ...method,
    input: { ref: "a" },
    requestId: second.id,
  });
  assert.notEqual(first.id, second.id);
  const result = { ok: true, value: { ref: "a", title: "甲" } };
  port.postMessage({ id: second.id, result });
  port.postMessage({ id: first.id, result: { ok: false, code: "DENIED" } });
  assert.deepEqual(await reading, result);
  assert.equal(await supported, false);
});

test("abort addresses only the original read, rejects uncloneable input and ignores late results", async (t) => {
  const { client, port, receive } = setup(t);
  const controller = new AbortController();
  const reading = client.read(
    method,
    { ref: "a" },
    { signal: controller.signal },
  );
  const { id } = await receive();
  controller.abort();
  assert.equal((await reading).code, "CANCELLED");
  assert.deepEqual(await receive(), { type: "cancel", id });
  port.postMessage({ id, result: { ok: true, value: "late" } });
  assert.equal(
    (await client.read(method, { ref: () => {} })).code,
    "INVALID_REQUEST",
  );
  const next = client.supports(method);
  const request = await receive();
  port.postMessage({ id: request.id, result: true });
  assert.equal(await next, true);
});
