import assert from "node:assert/strict";
import test from "node:test";
import {
  categoryOf,
  packageManifest,
  validateConfig,
} from "../src/project-contract.mjs";

const config = (fields) => ({
  displayName: "插件",
  permissions: [],
  ...fields,
});

test("category only affects presentation and never creates a page", () => {
  const service = config({ entry: "./plugin/index.ts" });
  const extension = config({ tools: "./plugin/tools.ts" });
  const page = { ...extension, app: {} };
  assert.equal(categoryOf(service), "service");
  assert.equal(categoryOf(extension), "extension");
  assert.equal(categoryOf(page), "application");
  const custom = { ...page, category: "extension" };
  assert.equal(categoryOf(custom), "extension");
  assert.deepEqual(validateConfig(custom), {});
  assert.throws(
    () => validateConfig({ ...service, category: "application" }),
    /app/,
  );
  assert.throws(
    () => validateConfig({ ...page, category: "unknown" }),
    /category/,
  );
  assert.throws(
    () => validateConfig({ ...service, entry: "./main/index.ts" }),
    /plugin/,
  );
});

test("service dependencies require explicit, non-overlapping methods", () => {
  const ref = { service: "rss.articles", major: 1, methods: ["search"] };
  const page = config({ app: {}, requires: [ref] });
  assert.doesNotThrow(() =>
    validateConfig({ ...page, optional: [{ ...ref, methods: ["read"] }] }),
  );
  assert.throws(() => validateConfig({ ...page, optional: [ref] }), /重复/);
  for (const value of [
    { major: 0 },
    { methods: ["*"] },
    { methods: [] },
    { scope: "all" },
  ])
    assert.throws(() =>
      validateConfig({ ...page, requires: [{ ...ref, ...value }] }),
    );
});

test("a project build declaration names two tools and cannot assign its own grant", () => {
  const projectBuilds = { read: "read_build", package: "make_package" };
  const provider = config({ entry: "./plugin/index.ts", projectBuilds });
  assert.doesNotThrow(() => validateConfig(provider));
  assert.deepEqual(packageManifest(provider).projectBuilds, projectBuilds);
  assert.throws(
    () => validateConfig(config({ app: {}, projectBuilds })),
    /entry/,
  );
  for (const patch of [
    { read: "" },
    { package: "read_build" },
    { package: "../builder" },
    { instanceNamespace: "@example/" },
  ]) {
    assert.throws(
      () =>
        validateConfig({
          ...provider,
          projectBuilds: { ...projectBuilds, ...patch },
        }),
      /projectBuilds/,
    );
  }
  assert.throws(
    () => validateConfig({ ...provider, pluginGrants: [] }),
    /未知应用配置/,
  );
});
