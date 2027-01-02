import { PRODUCT_KEYS, productId } from "@mewvis/product-config";
import { projectFile, readProject } from "./project.mjs";
import { build } from "esbuild";
import {
  mkdtemp,
  mkdir,
  writeFile,
  rm,
  cp,
  lstat,
  realpath,
} from "node:fs/promises";
import { resolve, join, dirname, relative } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { readExtensionPackage } from "@mewvis/plugin-host/management";

import { adaptMewvisPackage } from "@mewvis/plugin-adapters/package";
const sdkEntry = fileURLToPath(import.meta.resolve("@mewvis/plugin-sdk"));

export const resolveContributions = async (root, declaration) => {
  const pkg = readExtensionPackage(root, {
    checkEntry: false,
    decode: (metadata) => {
      if (metadata[PRODUCT_KEYS.pluginManifest] || metadata.contributes)
        throw new Error("请只在 plugin.config.ts 中声明插件能力");
      return adaptMewvisPackage({
        ...metadata,
        contributes: {
          ...declaration.contributes,
          displayName: declaration.displayName,
        },
      });
    },
  });
  const sources = {};
  if (pkg.manifest.modules.ui?.workspace?.actions) {
    if (!declaration.permissions?.includes("workspace-files"))
      throw new Error("原生工作区操作需要声明 workspace-files");
    sources.workspace = await projectFile(
      root,
      "./plugin/workspace.ts",
      "ui.workspace.actions",
    );
  }
  for (const [kind, module] of Object.entries(pkg.manifest.modules)) {
    if (module.entry)
      sources[kind] = await projectFile(
        root,
        "./plugin/" + kind + ".ts",
        "contributes.modules." + kind,
      );
  }
  return { pkg, sources };
};

export async function buildExtensionPackage(
  directory,
  { outputDir, contributions } = {},
) {
  const root = await realpath(resolve(directory));
  const { pkg, sources } =
    contributions ??
    (await resolveContributions(root, (await readProject(root)).config));
  const output = resolve(outputDir ?? join(pkg.root, "dist/plugin"));
  if (output === pkg.root || !relative(output, pkg.root).startsWith(".."))
    throw new Error("构建输出不能覆盖项目或其父目录");
  // Custom output must be absent. Replace dist/plugin only after building succeeds.
  const staging = await mkdtemp(join(tmpdir(), productId("-extension-build-")));
  try {
    if (sources.workspace) {
      await build({
        entryPoints: [sources.workspace],
        outfile: join(staging, "workspace.mjs"),
        bundle: true,
        platform: "node",
        format: "esm",
        target: "node22",
      });
    }
    for (const [kind, declaration] of Object.entries(pkg.manifest.modules)) {
      if (!declaration.entry) continue;
      const browser = kind === "ui";
      await build({
        stdin: {
          contents: `import definition from ${JSON.stringify(sources[kind])};
import { ${browser ? "adaptUIExtension" : "adaptAgentExtension"} as adapt } from ${JSON.stringify(fileURLToPath(import.meta.resolve("@mewvis/plugin-adapters")))};
export default adapt(definition);`,
          resolveDir: pkg.root,
          sourcefile: productId("-adapter-entry.js"),
        },
        outfile: resolve(staging, declaration.entry),
        bundle: true,
        platform: browser ? "browser" : "node",
        format: "esm",
        target: browser ? "es2022" : "node22",
        ...(browser && {
          jsx: "automatic",
          minify: true,
          define: { "process.env.NODE_ENV": '"production"' },
        }),
        alias: {
          "@mewvis/plugin-sdk/agent": fileURLToPath(
            import.meta.resolve("@mewvis/plugin-sdk/agent"),
          ),
          "@mewvis/plugin-sdk/ui": fileURLToPath(
            import.meta.resolve("@mewvis/plugin-sdk/ui"),
          ),
          "@mewvis/plugin-sdk/host": fileURLToPath(
            import.meta.resolve("@mewvis/plugin-sdk/host"),
          ),
          "@mewvis/plugin-sdk": sdkEntry,
        },
        ...(!browser && {
          banner: {
            js: "import { createRequire as __mewvisRequire } from 'node:module'; const require = __mewvisRequire(import.meta.url);",
          },
        }),
        plugins: [
          {
            name: productId("-plugin-boundary"),
            setup(builder) {
              builder.onResolve(
                {
                  filter:
                    /^@(?:earendil-works\/pi-|mewvis\/(?:agent-runtime|plugin-host|plugin-runtime))/,
                },
                (args) => ({
                  errors: [
                    {
                      text: `插件不能依赖宿主或 Agent 内部包：${args.path}`,
                    },
                  ],
                }),
              );
            },
          },
        ],
      });
    }
    const artifact = {
      name: pkg.packageJson.name,
      version: pkg.packageJson.version,
      type: "module",
      [PRODUCT_KEYS.pluginManifest]: { contributes: pkg.manifest },
    };
    for (const key of ["description", "license", "keywords"]) {
      if (pkg.packageJson[key] !== undefined)
        artifact[key] = pkg.packageJson[key];
    }
    await writeFile(
      join(staging, "package.json"),
      JSON.stringify(artifact, null, 2) + "\n",
    );
    for (const name of ["README.md", "LICENSE"]) {
      try {
        const path = join(pkg.root, name);
        if ((await lstat(path)).isFile()) await cp(path, join(staging, name));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    }
    readExtensionPackage(staging);
    const conventional = output === join(pkg.root, "dist/plugin");
    // Refuse custom output replacement, and never follow a substituted dist symlink.
    const parent = dirname(output);
    await mkdir(parent, { recursive: true });
    if (conventional && (await realpath(parent)) !== parent)
      throw new Error("构建输出父目录不能为符号链接");
    try {
      const current = await lstat(output);
      if (!conventional || current.isSymbolicLink())
        throw new Error("输出目录已存在或为符号链接");
      await rm(output, { recursive: true });
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    await cp(staging, output, {
      recursive: true,
      errorOnExist: true,
      force: false,
    });
    return readExtensionPackage(output);
  } finally {
    await rm(staging, { recursive: true, force: true });
  }
}
