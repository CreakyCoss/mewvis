import assert from "node:assert/strict";
import { test } from "node:test";
import { z } from "zod";
import { defineReadMethod, serviceRequestSchema, serviceResultSchema } from "@mewvis/plugin-contracts";

const ref = { service: "fixture.items", major: 1, method: "read" };
const request = { ...ref, requestId: "test-1", input: { ref: "a" } };
const result = { ok: true, value: { ref: "a", title: "甲" } };
const options = {
  input: z.strictObject({ ref: z.string().min(1) }),
  output: z.strictObject({ ref: z.string(), title: z.string() }),
  limits: { maxInputBytes: 11, maxOutputBytes: Buffer.byteLength(JSON.stringify(result.value)), timeoutMs: 1000 },
};
const read = defineReadMethod(ref, options);

test("a host method fixes the service, major, method, input and output", () => {
  assert.equal(read.effect, "read");
  assert.deepEqual(read.request.parse(request), request);
  assert.deepEqual(read.result.parse(result), result);
  for (const change of [{ service: "other" }, { major: 2 }, { method: "write" }, { input: { ref: 0 } }]) {
    assert.equal(read.request.safeParse({ ...request, ...change }).success, false);
  }
  assert.equal(read.result.safeParse({ ok: true, value: { ref: "a" } }).success, false);
  assert.throws(() => defineReadMethod(ref, { ...options, limits: { ...options.limits, timeoutMs: 0 } }));
});

test("no caller, installation, provider or scope can be injected into a request", () => {
  for (const key of ["applicationId", "installationId", "provider", "scope", "grants"]) {
    assert.equal(serviceRequestSchema.safeParse({ ...request, [key]: "other" }).success, false);
    assert.equal(read.request.safeParse({ ...request, [key]: "other" }).success, false);
  }
  assert.equal(read.request.safeParse({ ...request, input: { ref: "a", applicationId: "me" } }).success, false);
  assert.equal(serviceRequestSchema.safeParse({ ...request, input: undefined }).success, false);
  assert.equal(serviceRequestSchema.safeParse({ ...request, input: { callback() {} } }).success, false);
});

test("size limits use the UTF-8 encoding of each JSON payload", () => {
  assert.equal(read.request.safeParse({ ...request, input: { ref: "甲" } }).success, false);
  assert.equal(read.result.safeParse({ ok: true, value: { ref: "a", title: "甲乙" } }).success, false);
});

test("a failed or cancelled call has no value or arbitrary exception details", () => {
  const cancelled = { ok: false, code: "CANCELLED", message: "已取消", retryable: false };
  assert.deepEqual(read.result.parse(cancelled), cancelled);
  for (const invalid of [
    { ...cancelled, value: result.value },
    { ...cancelled, code: "OTHER" },
    { ...cancelled, stack: "private" },
  ]) {
    assert.equal(serviceResultSchema.safeParse(invalid).success, false);
    assert.equal(read.result.safeParse(invalid).success, false);
  }
});
