import assert from "node:assert/strict";
import { mkdir, mkdtemp, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import {
  applicationDirectory,
  PluginRegistry,
} from "../../dist/modules/plugins/registry.js";

test("local application projects can only use the host's bundled service", async (t) => {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "mewvis-project-service-")),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const id = "@mewvis/application-projects";
  const bundled = join(root, "builtins");
  const installed = join(root, "data");
  const packages = new PluginRegistry(installed, bundled);
  const fixture = async (path, name, extra = {}) => {
    await mkdir(path, { recursive: true });
    await writeFile(
      join(path, "package.json"),
      JSON.stringify({
        name,
        version: "0.1.0",
        type: "module",
        mewvis: {
          app: { version: 1, entry: "./index.js" },
          permissions: [],
          defaultEnabled: true,
          ...extra,
        },
      }),
    );
    await writeFile(join(path, "index.js"), "export default () => {};");
    return path;
  };
  const source = await fixture(join(root, "source"), id);
  await assert.rejects(packages.install(source, true), /宿主保留/);
  const alias = await fixture(join(root, "alias"), "@mewvis-project/live-test");
  await assert.rejects(packages.inspect(alias), /宿主保留/);
  const projectBuilds = { read: "read_snapshot", package: "pack_snapshot" };
  const fake = await fixture(join(root, "forged"), "@example/forged", {
    projectBuilds,
  });
  await assert.rejects(packages.inspect(fake), /系统授权/);
  await fixture(join(bundled, "untrusted"), "@example/untrusted", {
    projectBuilds,
  });
  assert.match((await packages.get("@example/untrusted")).error, /系统授权/);
  await rm(join(bundled, "untrusted"), { recursive: true });

  // An already installed package cannot shadow the project service after an upgrade.
  await fixture(join(applicationDirectory(installed, id), "package"), id);
  assert.equal((await packages.list()).length, 0);
  await fixture(join(bundled, "application-projects"), id, { projectBuilds });
  assert.deepEqual((await packages.get(id)).projectBuilds, projectBuilds);
  assert.equal((await packages.get(id)).source, "bundled");
  assert.equal((await packages.get(id)).enabled, true);
  const regular = "@example/ordinary";
  await fixture(join(bundled, "ordinary"), regular);
  await fixture(
    join(applicationDirectory(installed, regular), "package"),
    regular,
  );
  assert.equal((await packages.get(regular)).source, "bundled");
  await assert.rejects(
    packages.install(await fixture(join(root, "extra"), regular)),
    { code: "CONFLICT" },
  );
});
