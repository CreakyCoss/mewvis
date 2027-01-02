import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = process.cwd();
const cli = fileURLToPath(import.meta.resolve("@mewvis/plugin-dev/cli"));
const fixtureRoot = mkdtempSync(join(tmpdir(), "mewvis-app-tooling-"));
const sourceRoot = join(fixtureRoot, "hello-application");
const mewvisOutput = join(fixtureRoot, "output-mewvis");
const rssOutput = join(fixtureRoot, "rss");
const run = (...arguments_) =>
  execFileSync(process.execPath, [cli, ...arguments_], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });

try {
  assert.match(run("create", sourceRoot, "--name", "@example/hello", "--template", "tools"), /应用模板已创建/);
  const manifest=JSON.parse(readFileSync(join(sourceRoot, "package.json"), "utf8"));
  assert.equal(manifest.mewvis,undefined);
  assert.match(run("validate",sourceRoot), /应用校验通过/);
  const file=join(sourceRoot,"plugin.config.ts");
  const config=readFileSync(file,"utf8");
  writeFileSync(file,config.replace("permissions: [],",""));
  const missingPermissions=spawnSync(process.execPath,[cli,"validate",sourceRoot],{cwd:root,encoding:"utf8"});
  assert.notEqual(missingPermissions.status,0);
  assert.match(missingPermissions.stderr,/权限/);
  writeFileSync(file,config);
  run("pack", sourceRoot, "--target", "mewvis", "--out-dir", mewvisOutput);
  const mewvisManifest = JSON.parse(readFileSync(join(mewvisOutput, "package.json"), "utf8"));
  assert.equal(mewvisManifest.mewvis.app.entry, "./index.js");
  assert.deepEqual(mewvisManifest.mewvis.permissions, []);
  assert.equal(mewvisManifest.dependencies, undefined, "运行依赖必须进入 bundle，而不是泄漏到产物清单。");
  assert.equal(existsSync(join(mewvisOutput, "cordis.patch.yml")), false);

  const generatedModule = await import(`${pathToFileURL(join(mewvisOutput, "index.js")).href}?test=${Date.now()}`);
  assert.equal(typeof generatedModule.default?.apply, "function");

  mkdirSync(join(fixtureRoot, "not-a-build"));
  const unsafe = spawnSync(
    process.execPath,
    [cli, "pack", sourceRoot, "--target", "mewvis", "--out-dir", join(fixtureRoot, "not-a-build")],
    { cwd: root, encoding: "utf8", env: process.env },
  );
  assert.notEqual(unsafe.status, 0);
  assert.match(unsafe.stderr, /不是 Mewvis 构建产物/);

  run("validate", resolve(root, "../plugins/builtins/rss-reader"));
  run("pack", resolve(root, "../plugins/builtins/rss-reader"), "--out-dir", rssOutput);
  const rssSourceManifest = JSON.parse(
    readFileSync(resolve(root, "../plugins/builtins/rss-reader/package.json"), "utf8"),
  );
  const rssOutputManifest = JSON.parse(readFileSync(join(rssOutput, "package.json"), "utf8"));
  assert.equal(rssOutputManifest.dependencies, undefined);
  assert.deepEqual(rssOutputManifest.mewvis.permissions, ["network", "application-data", "open-external"]);
  assert.equal(existsSync(join(rssOutput, "THIRD_PARTY_NOTICES.md")), true);
  assert.equal(rssSourceManifest.mewvis, undefined);
  assert.deepEqual(
    rssOutputManifest.mewvis.services.map((item) => item.method),
    ["list", "search", "read"],
  );

  execFileSync(process.execPath, [resolve(root, "scripts/app/host/rss-application-e2e.mjs")], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, MEWVIS_RSS_APPLICATION_ROOT: rssOutput },
  });
  console.log("Application tooling E2E passed.");
} finally {
  rmSync(fixtureRoot, { recursive: true, force: true });
}
