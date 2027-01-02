import { PRODUCT_KEYS } from "@mewvis/product-config";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync } from "node:fs";
import { packApplication } from "@mewvis/plugin-dev/tooling";
import { loadRegistrations } from "../../scripts/registrations.mjs";
import { buildBook } from "./docs/book.mjs";
import { prepareRuntime as prepareProjectRuntime } from "../builtins/application-projects/scripts/runtime.mjs";
import { prepareRuntime } from "../builtins/app-workshop/scripts/runtime.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outputRoot = join(root, "dist");
const applicationsRoot = join(root, "builtins");
const builtinApplications = await loadRegistrations(
  join(root, "registry.json"),
  "plugins",
  applicationsRoot,
);
// The only sources eligible to run a native build are entries in this distribution's registry.
const pack = (application, outDir) =>
  packApplication({
    source: application.sourceRoot,
    outDir,
    quiet: Boolean(outDir),
    bundleNative: async (modulesRoot) => {
      const script = join(application.sourceRoot, "plugin/build.mjs");
      if (existsSync(script)) {
        const { buildNative } = await import(pathToFileURL(script).href);
        await buildNative(modulesRoot);
      }
    },
  });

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
  await buildBook();
  await prepareRuntime();
  await prepareProjectRuntime();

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
