import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

// Run the actual client sandbox bridge and CSP without loading the workbench.
const result = await build({
  entryPoints: [
    fileURLToPath(new URL("../../../src/workbench/pages/applications/run/sandbox-document.ts", import.meta.url)),
  ],
  bundle: true,
  write: false,
  format: "esm",
  target: "es2022",
  minify: true,
  plugins: [
    {
      name: "theme-css",
      setup(builder) {
        builder.onResolve({ filter: /tokens\.css\?raw$/ }, () => ({
          path: fileURLToPath(new URL("../../../../../packages/design-system/tokens.css", import.meta.url)),
          namespace: "theme",
        }));
        builder.onLoad({ filter: /.*/, namespace: "theme" }, async ({ path }) => ({
          contents: `export default ${JSON.stringify(await readFile(path, "utf8"))}`,
        }));
      },
    },
  ],
});
export const { sandboxDocument } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
);
