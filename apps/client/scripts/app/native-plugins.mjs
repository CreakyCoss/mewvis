import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { parseConfig } from "@mewvis/plugin-dev/config-source";
import { loadRegistrations } from "../../../scripts/registrations.mjs";

const plugins = fileURLToPath(new URL("../../../plugins/", import.meta.url));
const client = fileURLToPath(new URL("../../src/", import.meta.url));

// Both import lists are derived from reviewed source directories, never from a runtime catalog.
export const nativeUI = async (root = plugins) => {
  const registry = join(root, "registry.json");
  const entries = await loadRegistrations(registry, "plugins", join(root, "builtins"));
  const imports = [],
    modules = [],
    styles = [],
    watch = [registry];
  for (const { sourceRoot } of entries) {
    const configFile = join(sourceRoot, "plugin.config.ts");
    watch.push(configFile);
    const { config } = parseConfig(ts, await readFile(configFile, "utf8"));
    if (!config.contributes?.modules?.ui?.native) continue;
    const pkg = join(sourceRoot, "package.json");
    const ui = join(sourceRoot, "plugin/ui.tsx");
    const css = join(sourceRoot, "main/styles.css");
    const { name } = JSON.parse(await readFile(pkg, "utf8"));
    watch.push(pkg, ui);
    const id = "ui" + modules.length;
    imports.push(`import ${id} from ${JSON.stringify(ui.replaceAll("\\", "/"))};`);
    modules.push(`{ packageId: ${JSON.stringify(name)}, ui: ${id} }`);
    if (existsSync(css)) {
      watch.push(css);
      styles.push(`@import "${relative(client, css).replaceAll("\\", "/")}";`);
    }
  }
  return {
    script: [...imports, `export default [${modules.join(", ")}];`].join("\n"),
    styles: styles.join("\n"),
    watch,
  };
};

export const nativePluginUI = (root) => {
  const id = "virtual:mewvis-native-plugins";
  const stylesheet = join(client, "App.css").replaceAll("\\", "/");
  let current;
  return {
    name: "mewvis-native-plugins",
    enforce: "pre",
    async buildStart() {
      current = await nativeUI(root);
      for (const path of current.watch) this.addWatchFile(path);
    },
    resolveId(name) {
      if (name === id) return "\0" + id;
    },
    load(name) {
      if (name === "\0" + id) return current.script;
    },
    transform(source, name) {
      if (name.split("?")[0] === stylesheet) return source + "\n" + current.styles;
    },
  };
};
