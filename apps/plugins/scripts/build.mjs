import { PRODUCT_KEYS } from "@mewvis/product-config";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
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
await buildBook();
await prepareRuntime();
await prepareProjectRuntime();

await rm(outputRoot, { recursive: true, force: true });
await mkdir(outputRoot, { recursive: true });

const ids = new Set();
const plugins = [];
for (const application of builtinApplications) {
  const { manifest } = await packApplication({
    source: application.sourceRoot,
    outDir: join(outputRoot, application.name),
    quiet: true,
  });
  if (ids.has(manifest.name)) throw new Error(`重复内置插件：${manifest.name}`);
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
