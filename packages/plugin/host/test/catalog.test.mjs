import assert from "node:assert/strict";
import { test } from "node:test";
import { planPluginBindings } from "@mewvis/plugin-host";

const pkg = (packageId, ...contributions) => ({ schemaVersion: 1, packageId, contributions });
const read = (service, major = 1) => ({ service, major, method: "read" });
const needs = ({ service, major, method }) => ({ service, major, methods: [method] });
const provider = (ref, ...requires) => ({
  ...needs(ref),
  kind: "service",
  localId: "source",
  binding: "host",
  requires: requires.map(needs),
});
const tool = (ref) => ({
  kind: "tool",
  localId: "search",
  binding: "search",
  audience: "host-chat",
  requires: [needs(ref)],
});
const ref = read("fixture.items");
const page = { kind: "view", slot: "session.sidebar", localId: "sidebar", binding: "sidebar" };
const source = pkg("source", provider(ref));
const consumer = pkg("consumer", tool(ref));

test("resolve exact method versions within a single scope, including the same package", () => {
  const v2 = read("fixture.items", 2);
  const { contributions } = planPluginBindings(
    [pkg("source", provider(ref), tool(ref)), pkg("other", provider(v2)), pkg("dashboard", tool(v2))],
    [ref, v2],
  );
  assert.ok(contributions.every((entry) => !entry.blocked));
  assert.deepEqual(contributions[1].bindings, [{ method: ref, provider: { packageId: "source", localId: "source" } }]);
  assert.deepEqual(contributions[3].bindings, [{ method: v2, provider: { packageId: "other", localId: "source" } }]);
});

test("an invalid candidate catalog cannot replace another snapshot or alias existing data owners", () => {
  const snapshot = planPluginBindings([source, consumer], [ref]);
  assert.throws(() => planPluginBindings([source, source], [ref]), /Duplicate packageId/);
  assert.throws(() => planPluginBindings([source], [ref, ref]), /Duplicate service method/);
  for (const key of ["applicationId", "extensionId"]) {
    const input = [source, consumer].map((item) => ({ ...item, [key]: "old" }));
    assert.throws(() => planPluginBindings(input, [ref]), new RegExp("Duplicate " + key));
  }
  assert.equal(snapshot.contributions[1].bindings.length, 1);
});

test("conflicting providers do not win by discovery order or disable an unrelated view", () => {
  const other = pkg("other", provider(ref), page);
  for (const providers of [
    [other, source],
    [source, other],
  ]) {
    const { contributions } = planPluginBindings([...providers, consumer], [ref]);
    for (const entry of contributions) {
      assert.equal(entry.blocked, entry.localId !== "sidebar");
      assert.deepEqual(entry.bindings, []);
      if (entry.blocked) assert.equal(entry.issues[0].reason, "CONFLICT");
    }
  }
});

test("unregistered methods are never bound, even when a provider offers them", () => {
  const {
    contributions: [service, client],
  } = planPluginBindings([source, consumer], []);
  assert.equal(service.issues[0].reason, "UNKNOWN_METHOD");
  assert.equal(client.issues[0].reason, "PROVIDER_BLOCKED");
  assert.deepEqual(client.bindings, []);
});

test("missing methods block only required consumers, with no fallback across major versions", () => {
  for (const target of [read("other"), read(ref.service, 2), { ...ref, method: "list" }]) {
    const widget = { ...page, optional: [needs(target)], requires: [needs(ref)] };
    const {
      contributions: [, required, optional],
    } = planPluginBindings([source, pkg("client", tool(target), widget)], [ref, target]);
    assert.equal(required.blocked, true);
    assert.equal(optional.blocked, false);
    assert.equal(optional.issues[0].reason, target.service === "other" ? "MISSING_PROVIDER" : "INCOMPATIBLE");
    assert.deepEqual(
      optional.bindings.map((binding) => binding.method),
      [ref],
    );
  }
});

test("required cycles propagate to consumers without disabling optional integrations", () => {
  const a = read("a");
  const b = read("b");
  const view = { ...page, optional: [needs(b)] };
  const {
    contributions: [first, second, required, optional],
  } = planPluginBindings([pkg("a", provider(a, b)), pkg("b", provider(b, a)), pkg("client", tool(a), view)], [a, b]);
  for (const member of [first, second]) assert.equal(member.issues[0].reason, "CYCLE");
  assert.equal(required.blocked, true);
  assert.equal(optional.blocked, false);
  assert.equal(optional.issues[0].reason, "PROVIDER_BLOCKED");
  assert.deepEqual(optional.bindings, []);
  const soft = { ...provider(b), optional: [needs(a)] };
  assert.ok(
    planPluginBindings([pkg("a", provider(a, b)), pkg("b", soft)], [a, b]).contributions.every(
      (entry) => !entry.blocked,
    ),
  );
});
