import type { PluginConfig } from "@mewvis/plugin-dev";
import {
  PACKAGE_NAME,
  packageErrors,
  permissionErrors,
  validateConfig,
} from "@mewvis/plugin-dev/project-contract";
import {
  APP_ENTRY,
  CONFIG,
  validateFileName,
  type ProjectManifest,
  type FileMap,
  type ProjectImages,
} from "../contracts.js";
import ts from "./generated/compiler.js";

import { parseConfig } from "@mewvis/plugin-dev/config-source";

const projectUi = (config: PluginConfig): ProjectManifest["ui"] => {
  const ui = validateConfig(config);
  const errors = permissionErrors(config);
  if (errors.length) throw new Error(errors.join("\n"));
  if (config.contributes)
    throw new Error("Agent 和视图扩展请使用 plugin-dev 构建。");
  if (!ui) {
    const entry = config.entry ?? config.tools ?? config.skills;
    if (!entry) throw new Error("插件缺少入口。");
    return { entry };
  }
  const entry = ui.entry ?? "./" + APP_ENTRY;
  if (
    typeof entry !== "string" ||
    !entry.startsWith("./main/") ||
    entry.startsWith("./main/server/") ||
    !/\.[jt]sx?$/.test(entry) ||
    entry.endsWith(".d.ts")
  )
    throw new Error("app.entry 必须指向 ./main/ 内的页面文件。");
  validateFileName(entry.slice(2));
  return { ...ui, entry };
};

// Metadata is used for display without reading or compiling the user's sources.
// Validate these fields before exposing them to the launcher and permissions UI.
export const validateManifest = (manifest: ProjectManifest) => {
  const {
    name,
    version,
    displayName,
    description,
    permissions,
    agentAccess,
    ui,
  } = manifest;
  if (
    typeof name !== "string" ||
    !PACKAGE_NAME.test(name) ||
    name.length > 214 ||
    typeof version !== "string" ||
    !version.trim() ||
    typeof description !== "string" ||
    description.length > 500 ||
    typeof displayName !== "string" ||
    displayName.length > 80 ||
    typeof ui?.entry !== "string"
  )
    throw new Error("项目清单无效。");
  if (!manifest.headless)
    projectUi({ displayName, permissions, agentAccess, app: ui });
};

export class ProjectPackageError extends Error {}

function readPackage(source: string) {
  let pkg;
  try {
    pkg = JSON.parse(source);
  } catch (error) {
    throw new ProjectPackageError(
      "package.json 格式无效：" +
        (error instanceof Error ? error.message : String(error)),
    );
  }
  const errors = packageErrors(pkg);
  if (errors.length) throw new ProjectPackageError(errors.join("\n"));
  const description = pkg.description ?? "";
  if (typeof description !== "string" || description.length > 500)
    throw new ProjectPackageError("应用简介须为 500 个字符以内的文本。");
  return {
    name: pkg.name as string,
    version:
      typeof pkg.version === "string" && pkg.version.trim()
        ? pkg.version
        : "0.0.0",
    description,
  };
}

export const projectConfig = (files: FileMap) => {
  const { config } = parseConfig(ts, files[CONFIG] ?? "");
  const ui = projectUi(config);
  const images: ProjectImages = {};
  for (const key of ["icon", "cover"] as const) {
    const path = ui[key];
    if (path === undefined) continue;
    if (
      typeof path !== "string" ||
      !/^\.\/assets\/[\w-][\w.-]*\.(?:svg|png|webp|jpe?g)$/.test(path)
    )
      throw new Error(key + " 必须是 assets 下的本地图片。");
    images[key] = path;
  }
  if (config.displayName.length > 80) throw new Error("应用名称过长。");
  const manifest: ProjectManifest = {
    ...readPackage(files["package.json"]),
    ...(!config.app && { headless: true }),
    ...((config.entry ||
      config.tools ||
      config.skills ||
      config.requires?.length ||
      config.optional?.length) && { publishable: true }),
    displayName: config.displayName,
    permissions: config.permissions,
    ...(config.agentAccess && { agentAccess: config.agentAccess }),
    ui,
  };
  return { manifest, images, config };
};

export const withProjectImages = (source: string, refs: ProjectImages) => {
  const { file, object: config } = parseConfig(ts, source);
  const app = config.properties.find(
    (field) =>
      ts.isPropertyAssignment(field) &&
      (ts.isIdentifier(field.name) || ts.isStringLiteral(field.name)) &&
      field.name.text === "app",
  );
  if (
    !app ||
    !ts.isPropertyAssignment(app) ||
    !ts.isObjectLiteralExpression(app.initializer)
  )
    throw new Error("请在配置中声明 app 页面");
  const object = app.initializer;
  const remaining = { ...refs };
  for (const field of [...object.properties].reverse()) {
    if (
      !ts.isPropertyAssignment(field) ||
      !(ts.isIdentifier(field.name) || ts.isStringLiteral(field.name))
    )
      continue;
    const key = field.name.text;
    if ((key !== "icon" && key !== "cover") || !remaining[key]) continue;
    const value = field.initializer;
    if (!ts.isStringLiteralLike(value) || value.text !== remaining[key]) {
      source =
        source.slice(0, value.getStart(file)) +
        JSON.stringify(remaining[key]) +
        source.slice(value.end);
    }
    delete remaining[key];
  }
  const insert = Object.entries(remaining)
    .map(([key, path]) => "\n  " + key + ": " + JSON.stringify(path) + ",")
    .join("");
  const start = object.getStart(file) + 1;
  return source.slice(0, start) + insert + source.slice(start);
};
