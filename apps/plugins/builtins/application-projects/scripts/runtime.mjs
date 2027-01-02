import { applicationReactResolver } from "@mewvis/plugin-dev/tooling";
import {
  projectTemplates,
  readAuthoringFiles,
  readProjectTemplate,
} from "@mewvis/plugin-dev/templates";
import tailwindcss from "@tailwindcss/postcss";
import postcss from "postcss";
import { build } from "esbuild";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export async function prepareRuntime() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  const output = join(root, "main/server/generated");
  await mkdir(output, { recursive: true });
  const presets = {};
  for (const kind of ["icon", "cover"]) {
    const dir = join(root, "assets", kind + "s");
    presets[kind] = {};
    for (const name of (await readdir(dir)).sort()) {
      if (!name.endsWith(".svg")) continue;
      presets[kind][name.slice(0, -4)] =
        "data:image/svg+xml;base64," +
        (await readFile(join(dir, name))).toString("base64");
    }
  }
  await writeFile(
    join(output, "presets.ts"),
    `import type { PROJECT_IMAGE_NAMES } from "../../contracts.js";\nexport default ${JSON.stringify(presets)} satisfies { [K in keyof typeof PROJECT_IMAGE_NAMES]: Record<keyof (typeof PROJECT_IMAGE_NAMES)[K], string> };\n`,
  );
  // TypeScript's Node sys probes __filename at import time. This app needs only
  // the pure in-memory transpiler, so build without its filesystem/system adapter.
  await build({
    stdin: {
      contents: "import ts from 'typescript'; export default ts;",
      resolveDir: root,
    },
    outfile: join(output, "compiler.js"),
    bundle: true,
    platform: "node",
    format: "esm",
    define: { process: "undefined" },
    target: "es2022",
    minify: true,
  });
  await writeFile(
    join(output, "compiler.d.ts"),
    "export { default } from 'typescript';\n",
  );
  const nodeSdk = await build({
    stdin: {
      contents:
        'export * from "@mewvis/plugin-sdk"; export * from "@mewvis/plugin-sdk/services"; export * from "@mewvis/plugin-sdk/references";',
      resolveDir: root,
    },
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    target: "es2022",
    minify: true,
  });
  await writeFile(
    join(output, "node-sdk.ts"),
    "export default " + JSON.stringify(nodeSdk.outputFiles[0].text) + ";\n",
  );
  const templates = {};
  for (const id of projectTemplates)
    templates[id] = await readProjectTemplate(id, { includeAuthoring: false });
  const authoring = await readAuthoringFiles();
  await writeFile(
    join(output, "templates.ts"),
    `export const authoring = ${JSON.stringify(authoring)};\nexport default ${JSON.stringify(templates)};\n`,
  );

  // Resolve only trusted packages at release time. Editing a project never runs its
  // scripts, node_modules, PostCSS config or TypeScript configuration in the host.
  const components = join(
    dirname(fileURLToPath(import.meta.resolve("design-system/tokens.css"))),
    "components",
  );
  const paths = (await readdir(components, { recursive: true }))
    .map((path) => path.replaceAll("\\", "/"))
    .filter((path) => path.endsWith(".tsx"))
    .map((path) => "design-system/components/" + path.slice(0, -4))
    .sort();
  const deps = [
    "react",
    "react/jsx-runtime",
    "react-dom",
    "react-dom/client",
    ...[
      "browser",
      "data",
      "files",
      "files/react",
      "tools",
      "media",
      "views",
      "views/runtime",
    ].map((name) => "@mewvis/plugin-sdk/" + name),
    ...paths,
  ];
  const sdk = {
    index: await readFile(
      fileURLToPath(import.meta.resolve("@mewvis/plugin-sdk")).replace(
        /\.js$/,
        ".d.ts",
      ),
      "utf8",
    ),
  };
  for (const name of [
    ...deps,
    "@mewvis/plugin-sdk/services",
    "@mewvis/plugin-sdk/references",
    "@mewvis/plugin-sdk/chat",
    "@mewvis/plugin-sdk/chat/react",
  ]) {
    const prefix = "@mewvis/plugin-sdk/";
    if (name.startsWith(prefix)) {
      const file = fileURLToPath(import.meta.resolve(name)).replace(
        /\.js$/,
        ".d.ts",
      );
      sdk[name.slice(prefix.length)] = await readFile(file, "utf8");
    }
  }
  await writeFile(
    join(output, "sdk.ts"),
    "export default " + JSON.stringify(sdk) + ";\n",
  );
  const runtimes = {};
  for (const chat of [false, true]) {
    const modules = chat
      ? [...deps, "@mewvis/plugin-sdk/chat", "@mewvis/plugin-sdk/chat/react"]
      : deps;
    const { outputFiles } = await build({
      stdin: {
        contents:
          modules
            .map(
              (id, i) =>
                "import * as m" + i + " from " + JSON.stringify(id) + ";",
            )
            .join("\n") +
          "\nexport const modules = {" +
          modules.map((id, i) => JSON.stringify(id) + ":m" + i).join(",") +
          "};",
        resolveDir: root,
      },
      bundle: true,
      write: false,
      platform: "browser",
      format: "iife",
      globalName: "__projectRuntime",
      target: "es2022",
      minify: true,
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"production"' },
      plugins: chat ? [applicationReactResolver] : [],
    });
    runtimes[chat ? "chat" : "ui"] = outputFiles[0].text;
  }
  await writeFile(
    join(output, "runtime.ts"),
    "export const dependencies: string[] = " +
      JSON.stringify(deps) +
      ";\nexport default " +
      JSON.stringify(runtimes) +
      ";\n",
  );

  const css = await postcss([tailwindcss({ optimize: true })]).process(
    '@import "tailwindcss" source(none);\n@import "design-system/theme.css";',
    { from: join(root, "runtime.css") },
  );
  const theme = await build({
    stdin: { contents: css.css, loader: "css", resolveDir: root },
    loader: { ".woff2": "dataurl", ".woff": "dataurl" },
    bundle: true,
    minify: true,
    write: false,
  });
  await writeFile(
    join(output, "theme.ts"),
    "export default " + JSON.stringify(theme.outputFiles[0].text) + ";\n",
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await prepareRuntime();
