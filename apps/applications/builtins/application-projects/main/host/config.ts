import type { ApplicationConfig } from "@mewvis/app-dev";
import {
  PACKAGE_NAME,
  packageErrors,
  permissionErrors,
  validateConfig,
} from "@mewvis/app-dev/project-contract";
import {
  APP_ENTRY,
  CONFIG,
  validateFileName,
  type ProjectManifest,
  type FileMap,
  type ProjectImages,
} from "../contracts.js";
import ts from "./generated/compiler.js";

// Unlike the CLI, opening a folder or previewing an edit must never import the
// project's configuration into Node. Read only the literal passed to defineConfig.
function configLiteral(source: string) {
  const file = ts.createSourceFile(
    CONFIG,
    source,
    ts.ScriptTarget.ESNext,
    true,
  );
  const assignment = file.statements.find(ts.isExportAssignment);
  const call = assignment?.expression;
  if (
    !call ||
    assignment?.isExportEquals ||
    !ts.isCallExpression(call) ||
    !ts.isIdentifier(call.expression) ||
    call.expression.text !== "defineConfig" ||
    call.arguments.length !== 1 ||
    !ts.isObjectLiteralExpression(call.arguments[0])
  )
    throw new Error("请使用 export default defineConfig({ … }) 声明应用配置。");
  if (
    file.statements.some(
      (item) =>
        item !== assignment &&
        (!ts.isImportDeclaration(item) ||
          !ts.isStringLiteral(item.moduleSpecifier) ||
          item.moduleSpecifier.text !== "@mewvis/app-dev"),
    )
  )
    throw new Error("编辑器仅支持静态应用配置，不能执行配置脚本。");
  return { file, object: call.arguments[0] };
}

function literal(node: ts.Expression): unknown {
  if (ts.isStringLiteralLike(node)) return node.text;
  if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
  if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
  if (ts.isArrayLiteralExpression(node)) return node.elements.map(literal);
  if (ts.isObjectLiteralExpression(node)) {
    const result: Record<string, unknown> = Object.create(null);
    for (const field of node.properties) {
      if (
        !ts.isPropertyAssignment(field) ||
        !(ts.isIdentifier(field.name) || ts.isStringLiteral(field.name))
      )
        throw new Error("请使用静态键值声明配置，不能使用表达式或展开语法。");
      const key = field.name.text;
      if (Object.hasOwn(result, key) || key === "__proto__")
        throw new Error("配置项无效或重复：" + key);
      result[key] = literal(field.initializer);
    }
    return result;
  }
  throw new Error("应用配置只允许静态字符串、布尔值、数组与对象。");
}

const projectUi = (config: ApplicationConfig) => {
  const ui = validateConfig(config);
  const errors = permissionErrors(config);
  if (errors.length) throw new Error(errors.join("\n"));
  if (!ui) throw new Error("本地应用需要提供 UI 入口。");
  if (config.host)
    throw new Error(
      "编辑器不会执行项目中的 Node 宿主模块。请通过 app-dev 构建并安装含宿主模块的应用。",
    );
  const entry = ui.entry ?? "./" + APP_ENTRY;
  if (
    typeof entry !== "string" ||
    !entry.startsWith("./main/") ||
    entry.startsWith("./main/host/") ||
    !/\.[jt]sx?$/.test(entry) ||
    entry.endsWith(".d.ts")
  )
    throw new Error("ui.entry 必须指向 ./main/ 内的页面文件。");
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
  projectUi({ displayName, permissions, agentAccess, ui });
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
  const errors = packageErrors(pkg, true);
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
  const { object } = configLiteral(files[CONFIG] ?? "");
  const config = literal(object) as ApplicationConfig;
  const ui = projectUi(config);
  const images: ProjectImages = {};
  for (const key of ["icon", "cover"] as const) {
    const path = config[key];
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
    displayName: config.displayName,
    permissions: config.permissions,
    ...(config.agentAccess && { agentAccess: config.agentAccess }),
    ui,
  };
  return { manifest, images };
};

export const withProjectImages = (source: string, refs: ProjectImages) => {
  const { file, object } = configLiteral(source);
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
