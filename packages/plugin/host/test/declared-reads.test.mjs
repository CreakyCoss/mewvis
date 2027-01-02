import { test } from "node:test";
import assert from "node:assert/strict";
import {
  IssuedReferences,
  planPageReads,
  matchesReadResource,
} from "@mewvis/plugin-host";

const list = {
  service: "library",
  major: 1,
  method: "list",
  name: "list",
  audience: ["application"],
  resource: "shelf",
  issues: { collection: "books", field: "id" },
};
const read = {
  service: "library",
  major: 1,
  method: "read",
  name: "read",
  audience: ["application"],
  requiresReference: { from: "list", field: "book" },
};
test("required page dependencies resolve once, excluding self, ambiguous providers and chat-only methods", () => {
  const provider = { app: { id: "@example/books" }, items: [list, read] };
  const page = {
    id: "@example/dashboard",
    requires: [{ service: "library", major: 1, methods: ["list"] }],
    optional: [{ service: "library", major: 1, methods: ["read"] }],
  };
  const result = planPageReads(page, [provider]);
  assert.equal(result.ok, true);
  assert.deepEqual(
    result.bindings.map((binding) => [
      binding.consumer.packageId,
      binding.key,
      binding.required,
    ]),
    [
      [page.id, "library@1/list", true],
      [page.id, "library@1/read", false],
    ],
  );
  assert.equal(
    planPageReads(page, [{ ...provider, items: [list] }]).bindings.length,
    1,
  );
  for (const providers of [
    [],
    [{ ...provider, app: page }],
    [provider, { ...provider, app: { id: "@example/other" } }],
    [{ ...provider, items: [{ ...list, audience: ["host-chat"] }] }],
  ]) {
    assert.deepEqual(planPageReads(page, providers), {
      ok: false,
      key: "library@1/list",
    });
  }
});
test("issued references are isolated by provider and frame or conversation lifetime", () => {
  const scope = new IssuedReferences();
  const grant = scope.access("books", list);
  const bound = scope.access("books", read);
  const input = { book: "one" };
  assert.equal(bound.allows(input), false);
  assert.equal(grant.received({ books: [{ id: "one" }] }), true);
  assert.equal(bound.allows(input), true);
  assert.equal(scope.access("other", read).allows(input), false);
  assert.equal(
    new IssuedReferences().access("books", read).allows(input),
    false,
  );
  scope.clear();
  assert.equal(bound.allows(input), false);
  assert.equal(
    matchesReadResource(
      list,
      { shelf: "a" },
      { shelf: "a", books: [{ shelf: "b" }] },
    ),
    false,
  );
});
