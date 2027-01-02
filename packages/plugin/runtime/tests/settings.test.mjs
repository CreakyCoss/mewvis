import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, symlink, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createPluginSettings } from "../dist/settings-provider.js";

const temporary = async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-settings-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  return root;
};

const identity = (value) => value;

test("plugin settings isolate full package identities, validate before committing and notify once", async (t) => {
  const root = await temporary(t);
  const settings = await createPluginSettings("@first/test", root);
  const other = await createPluginSettings("@second/test", root);
  const first = settings.register("reader", identity, {
    base: { limit: 10 },
    validate(value) {
      if (value.limit < 0) throw new Error("negative limit");
    },
  });
  const second = other.register("reader", identity);
  const path = join(root, "@first/test/settings.yaml");
  assert.deepEqual(first.get(), { limit: 10 });
  await assert.rejects(stat(path), { code: "ENOENT" });
  const calls = [];
  const stop = first.watch((next, previous) => calls.push([next, previous]));
  await first.update({ limit: 12 });
  await assert.rejects(first.update({ limit: -1 }), /negative limit/);
  assert.equal(settings.describe()[0].revision, 1);
  assert.deepEqual(calls, [[{ limit: 12 }, { limit: 10 }]]);
  stop();
  await first.replace({ color: "blue" });
  assert.equal(calls.length, 1);
  assert.deepEqual(second.get(), {});
  const reloaded = await createPluginSettings("@first/test", root);
  assert.deepEqual(reloaded.register("reader", identity).get(), {
    color: "blue",
  });
  assert.equal((await stat(path)).mode & 0o777, 0o600);
  assert.throws(() => settings.register("reader", identity));
});

test("concurrent writers preserve sibling keys and reject a redirected settings file", async (t) => {
  const root = await temporary(t);
  const make = async (ns) =>
    (await createPluginSettings("test", root)).register(ns, identity);
  const [a, b, c] = await Promise.all([
    make("feed"),
    make("feed"),
    make("other"),
  ]);
  await Promise.all([
    a.update({ x: 1 }),
    b.update({ y: 2 }),
    c.update({ z: 3 }),
  ]);
  assert.deepEqual((await make("feed")).get(), { x: 1, y: 2 });
  assert.deepEqual((await make("other")).get(), { z: 3 });
  const path = join(root, "test/settings.yaml");
  const old = await readFile(path, "utf8");
  await rm(path);
  await symlink(join(root, "redirected"), path);
  await assert.rejects(a.update({ x: 5 }), /不能重定向/);
  await assert.rejects(make("feed"), /不能重定向/);
  assert.ok(old.includes("feed"));
  await assert.rejects(stat(join(root, "redirected")), { code: "ENOENT" });
});
