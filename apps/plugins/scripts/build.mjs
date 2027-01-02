import { PRODUCT_KEYS } from "@mewvis/product-config";
import { lstatSync } from "node:fs";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { packApplication } from "@mewvis/plugin-dev/tooling";
import { loadRegistrations } from "../../scripts/registrations.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = join(root, "dist");
const applicationsRoot = join(root, "builtins");
const builtinApplications = await loadRegistrations(
  join(root, "registry.json"),
  "plugins",
  applicationsRoot,
);
// Only this distribution's registered sources may supply build hooks.
async function buildHooks(sourceRoot) {
  const directory = join(sourceRoot, "plugin");
  const folder = lstatSync(directory, { throwIfNoEntry: false });
  if (!folder) return {};
  if (!folder.isDirectory())
    throw new Error(`插件入口必须是普通目录：${directory}`);
  const script = join(directory, "build.mjs");
  const file = lstatSync(script, { throwIfNoEntry: false });
  if (!file) return {};
  if (!file.isFile()) throw new Error(`构建入口必须是普通文件：${script}`);
  const hooks = await import(pathToFileURL(script).href);
  for (const name of ["prepare", "buildNative"]) {
    if (name in hooks && typeof hooks[name] !== "function")
      throw new Error(`${script} 的 ${name} 必须是函数`);
  }
  return hooks;
}

async function pack(application, outDir) {
  const { prepare, buildNative } = await buildHooks(application.sourceRoot);
  await prepare?.();
  return packApplication({
    source: application.sourceRoot,
    outDir,
    quiet: Boolean(outDir),
    bundleNative: buildNative,
  });
}

if (process.argv.includes("--single")) {
  const current = builtinApplications.find(
    (item) => item.sourceRoot === process.cwd(),
  );
  if (!current) throw new Error("请在已登记的内置插件目录下构建");
  await pack(current);
} else {
  await buildAll();
}

async function buildAll() {
  await rm(outputRoot, { recursive: true, force: true });
  await mkdir(outputRoot, { recursive: true });

  const ids = new Set();
  const plugins = [];
  for (const application of builtinApplications) {
    const { manifest } = await pack(
      application,
      join(outputRoot, application.name),
    );
    if (ids.has(manifest.name))
      throw new Error(`重复内置插件：${manifest.name}`);
    ids.add(manifest.name);
    const config = manifest[PRODUCT_KEYS.pluginManifest];
    plugins.push({
      name: application.name,
      packageId: manifest.name,
      category: config.category,
    });
  }

  await writeFile(
    join(outputRoot, "registry.json"),
    JSON.stringify({ plugins }, null, 2) + "\n",
  );

  console.log(
    `${builtinApplications.length} built-in plugins packed to ${outputRoot}`,
  );
}
