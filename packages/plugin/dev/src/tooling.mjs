import {
  PACKAGE_NAME,
  packageErrors,
  permissionErrors,
} from "./project-contract.mjs";
import {
  PRODUCT_CONFIG,
  APP_DISPLAY_NAME,
  PRODUCT_KEYS,
  PRODUCT_NAMESPACE,
  productDataName,
  productId,
} from "@mewvis/product-config";
import {
  access,
  cp,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { createRequire } from "node:module";
import {
  dirname,
  extname,
  isAbsolute,
  join,
  parse,
  relative,
  resolve,
  sep,
} from "node:path";
import { build } from "esbuild";
import { Ajv } from "ajv";
import { validateReferences } from "@mewvis/plugin-sdk/references";
import { validateServices } from "@mewvis/plugin-sdk/services";
import { buildExtensionPackage, resolveContributions } from "./modules.mjs";
import { packageManifest } from "./project-contract.mjs";

import {
  readProject,
  importSource,
  hostSource,
  uiSource,
  browserBoundary,
  loadHostEntry,
  loadTools,
  loadSkills,
} from "./project.mjs";
import {
  createProjectTemplate,
  projectTemplates,
  writeAuthoringFiles,
} from "./templates.mjs";
import { createReactApplication } from "./template.mjs";

const BUILD_MARKER = productDataName("-app-build.json");
const sdkEntry = createRequire(import.meta.url).resolve("@mewvis/plugin-sdk");

const mewvisSdkResolver = {
  name: productId("-app-sdk"),
  setup(buildContext) {
    buildContext.onResolve(
      {
        filter:
          /^@mewvis\/plugin-sdk(?:\/(?:browser|data|views(?:\/runtime)?|chat(?:\/react)?))?$/,
      },
      ({ path }) => ({
        path:
          path === "@mewvis/plugin-sdk"
            ? sdkEntry
            : createRequire(import.meta.url).resolve(path),
      }),
    );
  },
};

// One React instance per sandbox, supplied together with the shared Chat runtime.
export const applicationReactResolver = {
  name: productId("-shared-react"),
  setup(buildContext) {
    const modules = {
      react: "React",
      "react-dom": "ReactDOM",
      "react-dom/client": "ReactDOMClient",
      "react/jsx-runtime": "JSXRuntime",
      "react/jsx-dev-runtime": "JSXRuntime",
    };
    buildContext.onResolve(
      { filter: /^(react|react-dom)(\/.*)?$/ },
      ({ path }) => {
        if (!(path in modules))
          throw new Error(`不支持的应用 React 入口：${path}`);
        return { path, namespace: productId("-react") };
      },
    );
    buildContext.onLoad(
      { filter: /.*/, namespace: productId("-react") },
      async ({ path }) => {
        const source =
          path === "react/jsx-dev-runtime" ? "react/jsx-runtime" : path;
        const exports = Object.keys(await import(source)).filter(
          (name) => name !== "default" && name !== "module.exports",
        );
        return {
          contents:
            `const api = globalThis[${JSON.stringify(PRODUCT_KEYS.applicationReactGlobal)}].${modules[path]}; export default api;\n` +
            exports
              .map((name) => `export const ${name} = api.${name};`)
              .join("\n"),
          loader: "js",
        };
      },
    );
  },
};

const isObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const fileExists = async (path) => {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
};

const containedPath = (root, specifier, label) => {
  if (
    typeof specifier !== "string" ||
    !specifier.startsWith("./") ||
    isAbsolute(specifier)
  ) {
    throw new Error(`${label} 必须是以 ./ 开头的包内相对路径。`);
  }
  const path = resolve(root, specifier);
  if (path === root || !path.startsWith(`${root}${sep}`))
    throw new Error(`${label} 不能越过应用目录。`);
  return path;
};

const assertRealContained = async (root, path, label) => {
  const canonical = await realpath(path);
  if (canonical === root || !canonical.startsWith(`${root}${sep}`))
    throw new Error(`${label} 不能越过应用目录。`);
};

const packageId = (name) =>
  name
    .replace(/^@/, "")
    .replace(/\//g, "-")
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();

const readManifest = async (root) => {
  let manifest;
  try {
    manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  } catch (error) {
    throw new Error(
      `无法读取应用 package.json：${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!isObject(manifest))
    throw new Error("应用 package.json 必须是 JSON 对象。");
  return manifest;
};

export const validateApplication = async (source) => {
  const root = await realpath(resolve(source));
  const manifest = await readManifest(root);
  const project = await readProject(root);
  const problems = packageErrors(manifest);
  const { config, uiEntry } = project;
  manifest[PRODUCT_KEYS.pluginManifest] = packageManifest(
    config,
    uiEntry && "./" + relative(root, uiEntry).split(sep).join("/"),
  );
  const mewvis = manifest[PRODUCT_KEYS.pluginManifest];
  problems.push(...permissionErrors(mewvis));

  const assets = new Set([
    "./README.md",
    "./LICENSE",
    "./THIRD_PARTY_NOTICES.md",
  ]);
  const requiredAssets = new Set();
  for (const [key, maxKiB] of [
    ["icon", 256],
    ["cover", 1024],
  ]) {
    const entry = mewvis?.[key];
    if (entry === undefined) continue;
    try {
      const label = productId("." + key);
      const path = containedPath(root, entry, label);
      if (entry.includes("\\") || entry.split("/").includes(".."))
        throw new Error(`${label} 必须使用正斜杠，且不能包含 .. 路径段。`);
      if (
        ![".svg", ".png", ".webp", ".jpg", ".jpeg"].includes(
          extname(path).toLowerCase(),
        )
      )
        throw new Error(`${label} 只支持 SVG、PNG、WebP 或 JPEG 图片。`);
      await assertRealContained(root, path, label);
      const metadata = await stat(path);
      if (
        !metadata.isFile() ||
        metadata.size === 0 ||
        metadata.size > maxKiB * 1024
      )
        throw new Error(
          `${label} 必须是非空图片文件，且不能超过 ${maxKiB} KiB。`,
        );
      assets.add(entry);
      requiredAssets.add(entry);
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  for (const asset of assets) {
    try {
      const path = containedPath(root, asset, "应用资源路径");
      if (!(await fileExists(path))) {
        assets.delete(asset);
        if (requiredAssets.has(asset))
          problems.push(`声明的应用资源不存在：${asset}`);
      } else {
        await assertRealContained(root, path, `应用资源 ${asset}`);
      }
    } catch (error) {
      problems.push(error instanceof Error ? error.message : String(error));
    }
  }
  if (problems.length > 0) {
    throw new Error(
      `应用校验失败：\n${problems.map((problem) => `- ${problem.trim()}`).join("\n")}`,
    );
  }
  if (project.hostEntry) {
    const { readers } = await loadHostEntry(project);
    if (project.servicesEntry) {
      if (!project.config.permissions.includes("application-data"))
        throw new Error("只读存储服务需要声明 application-data");
      const definitions = (await importSource(project.servicesEntry)).default;
      const services = validateServices(
        JSON.parse(
          JSON.stringify(definitions, (_, value) => {
            if (
              typeof value === "function" ||
              typeof value === "symbol" ||
              value === undefined
            )
              throw new Error("services 仅支持静态 JSON 声明");
            return value;
          }),
        ),
      );
      const validator = new Ajv({ strict: true, addUsedSchema: false });
      for (const service of services) {
        validator.compile(service.input);
        validator.compile(service.output);
        const matches = readers.filter(
          ({ method }) =>
            method?.service === service.service &&
            method.major === service.major &&
            method.method === service.method,
        );
        if (matches.length !== 1 || typeof matches[0].read !== "function")
          throw new Error("找不到唯一的只读服务实现：" + service.name);
      }
      mewvis.services = services;
      if (project.referencesEntry) {
        const references = (await importSource(project.referencesEntry))
          .default;
        mewvis.references = validateReferences(
          structuredClone(references),
          services,
        );
      }
    }
  } else {
    await loadTools(project);
    await loadSkills(project);
  }
  const contributions = config.contributes
    ? await resolveContributions(root, config)
    : undefined;
  return Object.freeze({ root, manifest, assets, project, contributions });
};

const assertSafeOutput = async (sourceRoot, outputRoot) => {
  const filesystemRoot = parse(outputRoot).root;
  if (
    outputRoot === filesystemRoot ||
    outputRoot === sourceRoot ||
    sourceRoot.startsWith(`${outputRoot}${sep}`)
  ) {
    throw new Error(
      "输出目录不能是文件系统根目录、应用源码目录或源码目录的上级。",
    );
  }
  if (
    (await fileExists(outputRoot)) &&
    !(await fileExists(join(outputRoot, BUILD_MARKER)))
  ) {
    throw new Error(
      `输出目录已经存在且不是 ${APP_DISPLAY_NAME} 构建产物：${outputRoot}`,
    );
  }
};

const outputManifest = (manifest) => {
  const mewvis = structuredClone(manifest[PRODUCT_KEYS.pluginManifest]);
  const output = {
    name: manifest.name,
    version: typeof manifest.version === "string" ? manifest.version : "0.0.0",
    description:
      typeof manifest.description === "string" ? manifest.description : "",
    type: "module",
    ...(mewvis.app && { main: "./index.js", exports: "./index.js" }),
    bundled: true,
    [PRODUCT_KEYS.pluginManifest]: mewvis,
  };
  for (const field of [
    "license",
    "author",
    "repository",
    "homepage",
    "bugs",
    "keywords",
    "engines",
  ]) {
    if (manifest[field] !== undefined) output[field] = manifest[field];
  }
  return output;
};

export const packApplication = async ({
  source,
  target = PRODUCT_KEYS.pluginManifest,
  outDir,
  quiet = false,
  bundleNative,
}) => {
  if (target !== PRODUCT_KEYS.pluginManifest)
    throw new Error("不支持的打包目标");
  const validated = await validateApplication(source);
  const outputRoot = resolve(outDir ?? join(validated.root, "dist", target));
  await assertSafeOutput(validated.root, outputRoot);
  await mkdir(dirname(outputRoot), { recursive: true });
  const stagingRoot = await mkdtemp(
    join(dirname(outputRoot), productDataName("-app-pack-")),
  );

  try {
    if (validated.manifest[PRODUCT_KEYS.pluginManifest].app)
      await build({
        stdin: {
          contents: hostSource(validated.project, validated.manifest.name),
          resolveDir: validated.root,
          loader: "js",
        },
        outfile: join(stagingRoot, "index.js"),
        bundle: true,
        platform: "node",
        format: "esm",
        target: "node22",
        minify: false,
        sourcemap: false,
        banner: {
          js: 'import { createRequire as __mewvisCreateRequire } from "node:module"; const require = __mewvisCreateRequire(import.meta.url);',
        },
        plugins: [mewvisSdkResolver],
      });

    for (const asset of validated.assets) {
      const sourcePath = containedPath(validated.root, asset, "应用资源路径");
      const destination = join(
        stagingRoot,
        relative(validated.root, sourcePath),
      );
      await mkdir(dirname(destination), { recursive: true });
      await cp(sourcePath, destination, { recursive: true });
    }

    const manifest = outputManifest(validated.manifest);
    if (validated.contributions) {
      const modulesRoot = join(stagingRoot, "modules");
      const { manifest: contribution } = await buildExtensionPackage(
        validated.root,
        { outputDir: modulesRoot, contributions: validated.contributions },
      );
      for (const item of Object.values(contribution.modules)) {
        if (item.entry)
          item.entry = "./modules/" + item.entry.replace(/^\.\//, "");
      }
      // Only trusted distribution builds supply this callback. A project or manifest cannot install a build hook.
      if (contribution.modules.ui?.workspace?.actions && bundleNative)
        await bundleNative(modulesRoot);
      await rm(join(modulesRoot, "package.json"));
      manifest[PRODUCT_KEYS.pluginManifest].contributes = contribution;
    }
    if (manifest[PRODUCT_KEYS.pluginManifest].ui) {
      const ui = manifest[PRODUCT_KEYS.pluginManifest].ui;
      const bundle = await build({
        stdin: {
          contents: uiSource(validated.project),
          resolveDir: validated.root,
          loader: "js",
        },
        outfile: join(stagingRoot, PRODUCT_CONFIG.files.appUiScript),
        bundle: true,
        platform: "browser",
        format: "iife",
        target: "es2022",
        minify: true,
        logLevel: quiet ? "silent" : "warning",
        write: false,
        jsx: "automatic",
        nodePaths: [
          resolve(dirname(sdkEntry), "node_modules"),
          ...createRequire(import.meta.url).resolve.paths("react"),
        ],
        loader: {
          ".png": "dataurl",
          ".jpg": "dataurl",
          ".jpeg": "dataurl",
          ".svg": "dataurl",
          ".webp": "dataurl",
          ".woff": "dataurl",
          ".woff2": "dataurl",
        },
        define: { "process.env.NODE_ENV": '"production"' },
        plugins: [
          ...(await applicationStyles(validated.root)),
          browserBoundary(validated.root, validated.project),
          mewvisSdkResolver,
          ...(validated.manifest[
            PRODUCT_KEYS.pluginManifest
          ].permissions.includes("chat")
            ? [applicationReactResolver]
            : []),
        ],
      });
      let style = ui.style
        ? await readFile(
            containedPath(validated.root, ui.style, productId(".ui.style")),
            "utf8",
          )
        : "";
      for (const file of bundle.outputFiles) {
        if (file.path.endsWith(".css")) style += "\n" + file.text;
        else
          await writeFile(
            join(stagingRoot, PRODUCT_CONFIG.files.appUiScript),
            file.contents,
          );
      }
      if (
        Buffer.byteLength(
          bundle.outputFiles.find((file) => file.path.endsWith(".js")).text,
        ) >
        8 * 1024 * 1024
      )
        throw new Error("应用 UI 超过 8 MiB 宿主限制");
      if (Buffer.byteLength(style) > 2 * 1024 * 1024)
        throw new Error("应用样式超过 2 MiB 宿主限制");
      manifest[PRODUCT_KEYS.pluginManifest].ui = {
        ...ui,
        entry: `./${PRODUCT_CONFIG.files.appUiScript}`,
        ...(style ? { style: `./${PRODUCT_CONFIG.files.appUiStyle}` } : {}),
      };
      if (style)
        await writeFile(
          join(stagingRoot, PRODUCT_CONFIG.files.appUiStyle),
          style,
        );
    }
    await writeFile(
      join(stagingRoot, "package.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    await writeFile(
      join(stagingRoot, BUILD_MARKER),
      `${JSON.stringify({ version: 1, target, source: validated.manifest.name }, null, 2)}\n`,
      "utf8",
    );

    await rm(outputRoot, { recursive: true, force: true });
    await rename(stagingRoot, outputRoot);
  } catch (error) {
    await rm(stagingRoot, { recursive: true, force: true });
    throw error;
  }

  if (!quiet)
    console.log(
      `应用已打包：${validated.manifest.name} -> ${outputRoot} (${target})`,
    );
  return Object.freeze({
    outputRoot,
    target,
    manifest: JSON.parse(
      await readFile(join(outputRoot, "package.json"), "utf8"),
    ),
  });
};

const slugFromPath = (path) =>
  path
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const createApplication = async ({
  destination,
  name,
  template = "data",
  local = false,
}) => {
  if (template === "react")
    return createReactApplication({ destination, name, local });
  if (template !== "tools" && !projectTemplates.includes(template))
    throw new Error("模板必须是 data、chat、react 或 tools");
  const root = resolve(destination);
  if (await fileExists(root)) throw new Error(`目标目录已经存在：${root}`);
  const slug = slugFromPath(root.split(sep).at(-1) ?? "");
  const packageName = name ?? `@${PRODUCT_NAMESPACE}/${slug}`;
  if (!PACKAGE_NAME.test(packageName))
    throw new Error(`应用包名无效：${packageName}`);
  if (projectTemplates.includes(template))
    return createProjectTemplate({
      destination: root,
      template,
      name: packageName,
      local,
    });
  const toolName = packageId(packageName).replace(/-/g, "_");
  await mkdir(root, { recursive: true });

  const manifest = {
    name: packageName,
    version: "0.1.0",
    description: `${packageName} ${APP_DISPLAY_NAME} application`,
    type: "module",
    dependencies: { "@mewvis/plugin-sdk": "^0.1.0" },
    devDependencies: { "@mewvis/plugin-dev": "^0.1.0" },
  };
  await mkdir(join(root, "plugin"));
  await writeFile(
    join(root, "plugin.config.ts"),
    `import { defineConfig } from "@mewvis/plugin-dev";
export default defineConfig({displayName: ${JSON.stringify(slug || packageName)}, category: "extension", permissions: [], entry: "./plugin/index.js"});
`,
  );
  const entry = `import { defineApplication, defineSkill, defineTool } from "@mewvis/plugin-sdk";

const tool = defineTool({
  risk: "low",
  name: ${JSON.stringify(toolName)},
  description: ${JSON.stringify(`Example tool generated by ${APP_DISPLAY_NAME} application tooling.`)},
  parameters: { type: "object", properties: {}, additionalProperties: false },
  output: {
    schema: { type: "object", properties: { message: { type: "string" } }, required: ["message"], additionalProperties: false },
    render: (_args, value) => [{ type: "text", text: value.message }],
  },
  execute: () => ({ message: "Hello from ${packageName}" }),
});

const skill = defineSkill({
  name: ${JSON.stringify(packageId(packageName))},
  description: ${JSON.stringify(`Use the example ${APP_DISPLAY_NAME} application tool.`)},
  content: "Call the ${toolName} tool when the user asks to test this application.",
});

export default defineApplication({
  name: ${JSON.stringify(packageName)},
  inject: ["tools", "skills"],
  apply(ctx) {
    ctx.tools.register(tool);
    ctx.skills.register(skill);
  },
});
`;
  await writeFile(
    join(root, "package.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8",
  );
  await writeFile(join(root, "plugin/index.js"), entry, "utf8");
  await writeAuthoringFiles(root);
  await writeFile(
    join(root, "README.md"),
    `# ${packageName}\n\nCreated with ${APP_DISPLAY_NAME} application tooling.\n\nValidate with \`pnpm app:validate -- ${destination}\`.\n`,
    "utf8",
  );
  return Object.freeze({ root, name: packageName });
};

// A project's PostCSS pipeline is shared by production packaging and Vite preview.
async function applicationStyles(root) {
  const configPath = join(root, "postcss.config.mjs");
  try {
    await access(configPath);
  } catch {
    return [];
  }
  const { default: config } = await importSource(configPath);
  if (!config || !Array.isArray(config.plugins))
    throw new Error("postcss.config.mjs 必须提供 plugins 数组");
  const postcss = createRequire(join(root, "package.json"))("postcss");
  return [
    {
      name: "application-postcss",
      setup(context) {
        context.onLoad({ filter: /\.css$/ }, async ({ path }) => {
          if (path.includes(`${sep}node_modules${sep}`)) return;
          const result = await postcss(config.plugins).process(
            await readFile(path, "utf8"),
            { from: path },
          );
          return {
            contents: result.css,
            loader: "css",
            resolveDir: dirname(path),
          };
        });
      },
    },
  ];
}
