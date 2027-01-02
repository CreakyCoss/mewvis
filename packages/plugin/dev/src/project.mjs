import { validateConfig } from "./project-contract.mjs";
export { uiSource } from "./project-contract.mjs";
import {
  PRODUCT_CONFIG,
  APP_DISPLAY_NAME,
  PRODUCT_NAMESPACE,
  productDataName,
  productId,
} from "@mewvis/product-config";
import ts from "typescript";
import { parseConfig } from "./config-source.mjs";
import { readFile, access, mkdtemp, rm, realpath } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { build } from "esbuild";
import { isRiskLevel } from "@mewvis/chat-contracts";

export async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

// Bundle TS configuration/host modules beside their source so package resolution works
// outside the Mewvis repository too. Each load is fresh and cleans its own files.
export async function importSource(entry) {
  const temporary = await mkdtemp(
    join(dirname(entry), productDataName("-load-")),
  );
  try {
    const outfile = join(temporary, "module.mjs");
    await build({
      entryPoints: [entry],
      outfile,
      bundle: true,
      packages: "external",
      plugins: [
        {
          name: "plugin-authoring",
          setup(ctx) {
            ctx.onResolve(
              { filter: /^@mewvis\/plugin-(?:sdk|dev)(?:\/|$)/ },
              ({ path }) => ({
                path: fileURLToPath(import.meta.resolve(path)),
                external: true,
              }),
            );
          },
        },
      ],
      platform: "node",
      format: "esm",
      target: "node22",
      logLevel: "silent",
    });
    return await import(pathToFileURL(outfile).href);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function projectFile(root, value, label) {
  if (typeof value !== "string" || !value.startsWith("./"))
    throw new Error(`${label} 必须是 ./ 开头的项目内路径`);
  const file = await realpath(resolve(root, value));
  if (!file.startsWith(root + sep))
    throw new Error(`${label} 不能越过应用目录`);
  return file;
}

export async function readProject(root) {
  const file = join(root, PRODUCT_CONFIG.files.pluginConfig);
  if (!(await exists(file)))
    throw new Error("缺少 " + PRODUCT_CONFIG.files.pluginConfig);
  const { config } = parseConfig(
    ts,
    await readFile(
      await projectFile(
        root,
        "./" + PRODUCT_CONFIG.files.pluginConfig,
        "plugin.config.ts",
      ),
      "utf8",
    ),
  );
  const ui = validateConfig(config);
  const uiEntry = ui
    ? await projectFile(root, ui.entry ?? "./main/App.tsx", "app.entry")
    : undefined;
  const hostEntry = Object.hasOwn(config, "entry")
    ? await projectFile(root, config.entry, "entry")
    : undefined;
  const toolsEntry = Object.hasOwn(config, "tools")
    ? await projectFile(root, config.tools, "tools")
    : undefined;
  const skillsEntry = Object.hasOwn(config, "skills")
    ? await projectFile(root, config.skills, "skills")
    : undefined;
  const servicesEntry = Object.hasOwn(config, "services")
    ? await projectFile(root, config.services, "services")
    : undefined;
  const referencesEntry = config.references
    ? await projectFile(root, config.references, "references")
    : undefined;
  return {
    config,
    uiEntry,
    hostEntry,
    toolsEntry,
    skillsEntry,
    servicesEntry,
    referencesEntry,
  };
}

export { hostSource } from "./project-contract.mjs";

export async function loadTools(project) {
  if (!project.toolsEntry) return [];
  const { default: tools } = await importSource(project.toolsEntry);
  return validateTools(tools);
}

function validateTools(tools) {
  if (!Array.isArray(tools)) throw new Error("tools 模块必须默认导出工具数组");
  const names = new Set();
  for (const tool of tools) {
    if (
      !tool ||
      typeof tool.name !== "string" ||
      !tool.name ||
      typeof tool.execute !== "function" ||
      !tool.parameters
    )
      throw new Error("宿主工具定义无效");
    if (!tool.output?.schema || typeof tool.output.render !== "function")
      throw new Error(
        `宿主工具 ${tool.name} 必须声明 output.schema 和 output.render`,
      );
    if (!isRiskLevel(tool.risk))
      throw new Error(
        `宿主工具 ${tool.name} 必须声明 risk：low、medium 或 high`,
      );
    if (names.has(tool.name)) throw new Error(`宿主工具名称重复：${tool.name}`);
    names.add(tool.name);
  }
  return tools;
}

export async function loadSkills(project) {
  if (!project.skillsEntry) return [];
  const { default: skills } = await importSource(project.skillsEntry);
  return validateSkills(skills);
}

function validateSkills(skills) {
  if (!Array.isArray(skills))
    throw new Error("skills 模块必须默认导出技能数组");
  const names = new Set();
  for (const skill of skills) {
    if (
      !skill ||
      ["name", "description", "content"].some(
        (key) => typeof skill[key] !== "string" || !skill[key].trim(),
      )
    )
      throw new Error("宿主技能必须声明非空 name、description 和 content");
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(skill.name))
      throw new Error(
        `宿主技能名称必须使用小写字母、数字和单个连字符：${skill.name}`,
      );
    if (skill.source !== undefined && typeof skill.source !== "string")
      throw new Error(`宿主技能 ${skill.name} 的 source 必须是字符串`);
    if (
      skill.invocation !== undefined &&
      (!skill.invocation ||
        typeof skill.invocation.modelInvocable !== "boolean" ||
        typeof skill.invocation.userInvocable !== "boolean")
    )
      throw new Error(
        `宿主技能 ${skill.name} 的 invocation 必须声明 modelInvocable 和 userInvocable 布尔值`,
      );
    if (names.has(skill.name))
      throw new Error(`宿主技能名称重复：${skill.name}`);
    names.add(skill.name);
  }
  return skills;
}

export async function loadHostEntry(project) {
  if (!project.hostEntry) return null;
  const { default: application } = await importSource(project.hostEntry);
  if (!application || typeof application.apply !== "function")
    throw new Error("entry 必须默认导出 SDK 应用");
  const tools = [];
  const skills = [];
  const readers = [];
  await application.apply({
    settings: {
      register(_namespace, _schema, options) {
        let value = structuredClone(options?.base ?? {});
        return {
          get: () => value,
          update: (next) => {
            value = { ...value, ...next };
          },
        };
      },
    },
    get: (key) =>
      key === "storage" ? { getItem: async () => null } : undefined,
    provide: (key, value) => {
      if (key === "pluginRead") readers.push(...value);
    },
    tools: { register: (tool) => tools.push(tool) },
    skills: { register: (skill) => skills.push(skill) },
    // The in-memory preview has no real registered directories.
    workspaces: {
      get: async () => {
        throw new Error(`请在 ${APP_DISPLAY_NAME} 桌面宿主中选择真实工作区`);
      },
    },
  });
  return {
    tools: validateTools(tools),
    skills: validateSkills(skills),
    readers,
  };
}

export function isHostFile(root, project, path) {
  const normalize = (value) => value.replaceAll("\\", "/");
  const file = normalize(path);
  const directories = [join(root, "main", "server"), join(root, "plugin")];
  const entries = [
    project.hostEntry,
    project.toolsEntry,
    project.skillsEntry,
    project.servicesEntry,
    project.referencesEntry,
  ].filter(Boolean);
  for (const entry of entries)
    if (dirname(entry) !== root) directories.push(dirname(entry));
  return (
    entries.some((entry) => file === normalize(entry)) ||
    directories.some((directory) => file.startsWith(normalize(directory) + "/"))
  );
}

// Runtime imports cannot cross from browser business code into main/server or plugin.
export function browserBoundary(root, project) {
  return {
    name: productId("-browser-boundary"),
    setup(context) {
      context.onResolve(
        { filter: /^@mewvis\/plugin-sdk\/chat(?:\/react)?$/ },
        () => {
          if (!project.config.permissions.includes("chat"))
            throw new Error(
              `使用 Chat SDK 必须在 ${PRODUCT_CONFIG.files.pluginConfig} 声明 chat 权限`,
            );
        },
      );
      context.onLoad({ filter: /\.[cm]?[jt]sx?$/ }, async ({ path }) => {
        if (isHostFile(root, project, path))
          throw new Error(
            "React 页面不能导入 host 实现，请通过 @mewvis/plugin-sdk/browser 调用宿主工具；共享类型请放 main/contracts.ts",
          );
      });
    },
  };
}
