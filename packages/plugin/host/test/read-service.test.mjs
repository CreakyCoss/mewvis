import assert from "node:assert/strict";
import { test } from "node:test";
import { ReadService } from "@mewvis/plugin-host";
import { options, dashboard, host, stranger, ref, request, item } from "./fixtures/items.mjs";

function fixture(read, timeout, audit) {
  const service = new ReadService({ ...options(timeout), audit });
  const bind = (installationId = "source-A") => {
    const lifetime = new AbortController();
    service.bind({ installationId, signal: lifetime.signal, read });
    return lifetime;
  };
  const first = bind();
  for (const actor of [host, dashboard]) service.grant(actor, ["a"]);
  return { service, first, bind, workbench: service.connect(host), board: service.connect(dashboard) };
}

test("fixed consumer, installation, session and per-resource grants, with minimal audit data", async () => {
  const log = [];
  let calls = 0;
  const { service, workbench, board } = fixture(
    async (input, { resource }) => {
      calls++;
      assert.deepEqual(input, { ref: "a" });
      assert.equal(resource, "a");
      return item;
    },
    1000,
    (event) => log.push(event),
  );
  assert.ok(board.supports(ref));
  assert.equal(board.supports({ ...ref, method: "write" }), false);
  for (const client of [workbench, board]) assert.deepEqual(await client.call(request()), item);
  assert.deepEqual(
    log.map((e) => e.consumer.packageId),
    [host.packageId, dashboard.packageId],
  );
  assert.doesNotMatch(JSON.stringify(log), /甲|installationId|input|title/);
  const denied = await board.call(request("b"));
  assert.equal(denied.code, "DENIED");
  assert.deepEqual(await board.call(request("unknown")), denied);
  for (const principal of [
    stranger,
    { ...host, installationId: "other" },
    { ...dashboard, scope: "another-session" },
  ]) {
    const client = service.connect(principal);
    assert.equal(client.supports(ref), false);
    assert.deepEqual(await client.call(request()), denied);
  }
  assert.throws(() => service.grant({ ...stranger, localId: "undeclared" }, ["a"]));
  assert.equal((await board.call({ ...request(), applicationId: "fake" })).code, "INVALID_REQUEST");
  assert.equal((await board.call({ ...request(), input: { ref: "a", provider: "fake" } })).code, "INVALID_REQUEST");
  assert.equal((await board.call({ ...request(), method: "write" })).code, "INCOMPATIBLE");
  assert.equal((await board.call({ ...request(), major: 2 })).code, "INCOMPATIBLE");
  assert.equal(calls, 2);
});

test("adding a page validates the method and identity without sharing or resetting grants", async () => {
  const { service, board } = fixture(async () => item);
  const principal = { ...dashboard, packageId: "cards" };
  const page = {
    schemaVersion: 1,
    packageId: principal.packageId,
    applicationId: "@test/cards",
    contributions: [
      {
        kind: "app",
        localId: principal.localId,
        binding: "cards",
        requires: [{ service: ref.service, major: ref.major, methods: [ref.method] }],
      },
    ],
  };
  const wrong = structuredClone(page);
  wrong.contributions[0].requires[0].methods = ["other"];
  assert.throws(() => service.addPages([wrong]), /no declared read binding/);
  assert.throws(() => service.grant(principal, ["a"]));
  service.addPages([page]);
  service.addPages([structuredClone(page)]);
  assert.throws(() => service.addPages([{ ...page, applicationId: "@test/other" }]), /Duplicate packageId/);
  assert.throws(() => service.addPages([{ ...page, packageId: "otherpage" }]), /Duplicate applicationId/);
  assert.throws(
    () => service.addPages([{ ...page, contributions: [{ kind: "tool" }] }]),
    /Expected an application page/,
  );
  const client = service.connect(principal);
  assert.equal((await client.call(request())).code, "DENIED");
  service.grant(principal, ["a"]);
  assert.deepEqual(await client.call(request()), item);
  assert.deepEqual(await board.call(request()), item);
  service.revoke(principal);
  assert.deepEqual(await board.call(request()), item);
});

test("revocation cancels in-flight work, drops late results and preserves unrelated grants", async () => {
  let signal;
  const late = Promise.withResolvers();
  const { service, board, workbench } = fixture(async (_, ctx) => {
    if (signal) return item;
    signal = ctx.signal;
    return late.promise;
  });
  const pending = board.call(request());
  assert.equal((await board.call(request())).code, "INVALID_REQUEST");
  service.revoke(dashboard);
  assert.ok(signal.aborted);
  assert.equal((await pending).code, "REVOKED");
  late.resolve(item);
  assert.equal(board.supports(ref), false);
  assert.equal((await board.call(request())).code, "DENIED");
  assert.deepEqual(await workbench.call(request()), item);
  service.grant(dashboard, ["b"]);
  assert.equal((await board.call(request())).code, "DENIED");
});

test("provider generations cannot be replayed and a replacement cannot inherit grants", async () => {
  const { service, workbench, bind, first } = fixture(async () => item);
  first.abort();
  assert.equal((await workbench.call(request())).code, "REVOKED");
  bind();
  assert.equal((await workbench.call(request())).code, "REVOKED");
  const next = service.connect(host);
  assert.deepEqual(await next.call(request()), item);
  bind("replacement");
  assert.equal(next.supports(ref), false);
  assert.equal((await service.connect(host).call(request())).code, "DENIED");
  service.dispose();
  assert.throws(() => bind());
});

test("timeout, caller abort, disconnect, grant replacement and provider restart propagate cancellation", async () => {
  for (const [action, code] of [
    [() => {}, "TIMEOUT"],
    [({ controller }) => controller.abort(), "CANCELLED"],
    [({ board }) => board.close(), "REVOKED"],
    [({ service }) => service.grant(dashboard, ["b"]), "REVOKED"],
    [({ bind }) => bind(), "REVOKED"],
    [({ service }) => service.dispose(), "REVOKED"],
  ]) {
    let signal;
    const context = fixture(async (_, ctx) => {
      signal = ctx.signal;
      return new Promise(() => {});
    }, 25);
    const controller = new AbortController();
    const pending = context.board.call(request(), controller.signal);
    action({ ...context, controller });
    assert.equal((await pending).code, code);
    assert.ok(signal.aborted);
  }
});

test("reject recursive calls, misdirected results, oversized data and private failures", async () => {
  const { board } = fixture(async () => board.call(request("a", "nested")));
  assert.equal((await board.call(request())).code, "DENIED");
  for (const response of [
    { ok: true, value: { ref: "b", title: "乙" } },
    { ok: true, value: { ref: "a", title: "甲".repeat(65) } },
    { ok: true, value: { ref: "a", title: 0 } },
    { ok: true, value: { ref: "a", title: "甲", extra: "private" } },
  ])
    assert.equal((await fixture(async () => response).board.call(request())).code, "INVALID_RESULT");
  for (const read of [
    async () => {
      throw new Error("private");
    },
    async () => ({ ok: false, code: "FAILED", message: "private", retryable: true }),
  ]) {
    const outcome = await fixture(read).board.call(request());
    assert.equal(outcome.code, "FAILED");
    assert.doesNotMatch(JSON.stringify(outcome), /private/);
  }
});
