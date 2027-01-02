import assert from "node:assert/strict";
import { test } from "node:test";
import { pluginDescriptorSchema } from "@mewvis/plugin-contracts";

const page = { kind: "app", localId: "reader", binding: "existing-ui" };
const search = { service: "rss.articles", major: 1, methods: ["search"] };
const tool = { kind: "tool", localId: "search", binding: "rss-search", audience: "host-chat", requires: [search] };
const pkg = {
  schemaVersion: 1,
  packageId: "app/@mewvis/rss-reader",
  applicationId: "@mewvis/rss-reader",
  contributions: [page, tool],
};
const valid = (descriptor) => pluginDescriptorSchema.safeParse(descriptor).success;

test("one package can own application data and session state with independent contributions", () => {
  const combined = {
    ...pkg,
    extensionId: "mewvis.reader",
    contributions: [
      page,
      tool,
      { ...search, kind: "service", localId: "articles", binding: "reader-host" },
      { kind: "skill", localId: "summary", binding: "summary", audience: "application" },
      { kind: "view", localId: "sidebar", binding: "sidebar", slot: "session.sidebar", order: 20 },
      ...["command", "settings", "event", "middleware"].map((kind) => ({ kind, localId: kind, binding: kind })),
    ],
  };
  assert.deepEqual(pluginDescriptorSchema.parse(combined), combined);
  assert.ok(valid({ ...pkg, contributions: [] }));
  assert.ok(valid({ ...pkg, applicationId: undefined, contributions: [tool] }));
  assert.equal(valid({ ...pkg, applicationId: undefined }), false);
  assert.equal(
    valid({ ...pkg, applicationId: undefined, contributions: [{ ...tool, audience: "application" }] }),
    false,
  );
});

test("identity and dependency declarations must be unambiguous", () => {
  for (const contributions of [
    [page, { ...tool, localId: page.localId }],
    [page, { ...page, localId: "other" }],
    [{ ...tool, requires: [search, search] }],
    [{ ...tool, optional: [search] }],
    [{ ...tool, requires: [{ ...search, methods: [] }] }],
    [{ ...tool, requires: [{ ...search, major: 0 }] }],
    [{ kind: "service", localId: "a", binding: "a", ...search, methods: ["read", "read"] }],
  ])
    assert.equal(valid({ ...pkg, contributions }), false);
});

test("a descriptor cannot select an executable, supply host policy, or silently widen audience", () => {
  for (const descriptor of [
    { ...pkg, schemaVersion: 2 },
    { ...pkg, packageId: "../other" },
    ...["installationId", "enabled", "trusted", "grants"].map((field) => ({ ...pkg, [field]: true })),
    ...[
      { ...page, kind: "host" },
      { ...page, binding: "./index.js" },
      { ...page, binding: "https://example.invalid" },
      { ...page, binding: () => {} },
      { ...page, kind: "view", slot: "session.sidebar", native: true },
      { ...tool, audience: undefined },
      { ...tool, audience: "all" },
    ].map((entry) => ({ ...pkg, contributions: [entry] })),
  ])
    assert.equal(valid(descriptor), false);
});
