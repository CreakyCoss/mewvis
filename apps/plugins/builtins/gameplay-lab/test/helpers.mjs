import { buildSync } from "esbuild";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const require = createRequire(import.meta.url);
export const root = fileURLToPath(new URL("../main/", import.meta.url));
export const fixture = (name) =>
  JSON.parse(
    readFileSync(new URL("./fixtures/" + name, import.meta.url), "utf8"),
  );
export function bundle(contents, options = {}) {
  return buildSync({
    stdin: { contents, resolveDir: root, loader: "ts" },
    bundle: true,
    platform: "node",
    jsx: "automatic",
    format: "cjs",
    write: false,
    metafile: true,
    packages: "external",
    loader: { ".css": "empty", ".webp": "dataurl" },
    ...options,
  });
}
export function load(contents) {
  const module = { exports: {} };
  const { outputFiles } = bundle(contents);
  new Function("module", "exports", "require", outputFiles[0].text)(
    module,
    module.exports,
    require,
  );
  return module.exports;
}
export function engine(extra = "") {
  return load(
    'export * from "./editor"; export * from "./editor/protocol"; export {core} from "./editor/modules/core";' +
      extra,
  );
}
export function full(extra = "") {
  const extensions = fileURLToPath(
    new URL("./fixtures/extensions.ts", import.meta.url),
  );
  const lib = engine(
    'export {grid} from "./editor/modules/grid";export {graph} from "./editor/modules/graph";export {area,travel} from ' +
      JSON.stringify(extensions) +
      ";" +
      extra,
  );
  return {
    ...lib,
    editor: lib.createEditor({
      modules: [lib.core, lib.grid, lib.graph, lib.area, lib.travel],
    }),
  };
}
