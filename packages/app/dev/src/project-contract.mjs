import {
  PRODUCT_CONFIG,
  PRODUCT_NAMESPACE,
  PRODUCT_KEYS,
  productId,
} from "@mewvis/product-config";
import { Ajv } from "ajv";
import accessSchema from "@mewvis/chat-contracts/agent-access.schema.json" with { type: "json" };

const accessValidator = new Ajv({ allErrors: true }).compile({
  ...accessSchema,
  anyOf: undefined,
  $ref: "#/definitions/AgentAccess",
});
export const PACKAGE_NAME =
  /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const PERMISSIONS = new Set([
  "network",
  "application-data",
  "application-workspaces",
  "workspace-files",
  "open-external",
  "process",
  "chat",
  "chat-knowledge",
  "embedded-views",
]);

export function packageErrors(manifest, hasConfig) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    return ["应用 package.json 必须是 JSON 对象。"];
  const problems = [];
  const name = typeof manifest.name === "string" ? manifest.name.trim() : "";
  if (!PACKAGE_NAME.test(name) || name.length > 214 || name !== manifest.name)
    problems.push("name 必须是安全且不含首尾空格的 npm 包名。");
  if (manifest.type !== "module") problems.push('type 必须是 "module"。');
  if (hasConfig && manifest[PRODUCT_KEYS.applicationManifest] !== undefined)
    problems.push(
      `使用 ${PRODUCT_CONFIG.files.appConfig} 的项目不应在 package.json 重复声明 ${PRODUCT_NAMESPACE}`,
    );
  return problems;
}

export function permissionErrors(mewvis) {
  const problems = [];
  if (!Array.isArray(mewvis?.permissions)) {
    problems.push(
      productId(
        ".permissions 必须是权限用途数组；没有额外能力时请声明空数组。",
      ),
    );
  } else {
    const unique = new Set(mewvis.permissions);
    if (unique.size !== mewvis.permissions.length)
      problems.push(productId(".permissions 不能包含重复项。"));
    for (const permission of unique) {
      if (typeof permission !== "string" || !PERMISSIONS.has(permission)) {
        problems.push(`不支持的应用权限：${String(permission)}。`);
      }
    }
  }

  if (mewvis?.agentAccess !== undefined && !accessValidator(mewvis.agentAccess))
    problems.push(
      `${PRODUCT_NAMESPACE}.agentAccess 不符合权限协议：${JSON.stringify(accessValidator.errors)}`,
    );

  return problems;
}

export function validateConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config))
    throw new Error(`${PRODUCT_CONFIG.files.appConfig} 必须默认导出应用配置`);
  const allowed = [
    "displayName",
    "icon",
    "cover",
    "permissions",
    "agentAccess",
    "defaultEnabled",
    "ui",
    "host",
  ];
  for (const key of Object.keys(config))
    if (!allowed.includes(key)) throw new Error(`未知应用配置：${key}`);
  if (typeof config.displayName !== "string" || !config.displayName.trim())
    throw new Error("displayName 不能为空");
  if (
    config.defaultEnabled !== undefined &&
    typeof config.defaultEnabled !== "boolean"
  )
    throw new Error("defaultEnabled 必须是布尔值");
  if (
    config.host !== undefined &&
    (!config.host ||
      typeof config.host !== "object" ||
      Array.isArray(config.host) ||
      Object.keys(config.host).some(
        (key) => !["entry", "tools", "skills"].includes(key),
      ) ||
      (!Object.hasOwn(config.host, "entry") &&
        !Object.hasOwn(config.host, "tools") &&
        !Object.hasOwn(config.host, "skills")) ||
      (Object.hasOwn(config.host, "entry") &&
        (Object.hasOwn(config.host, "tools") ||
          Object.hasOwn(config.host, "skills"))))
  )
    throw new Error("host 必须声明 entry，或声明 tools/skills 模块");
  const ui = config.ui === false ? undefined : (config.ui ?? {});
  if (
    ui &&
    (typeof ui !== "object" ||
      Array.isArray(ui) ||
      Object.keys(ui).some(
        (key) => !["entry", "title", "layout", "immersive"].includes(key),
      ))
  )
    throw new Error("ui 配置无效");
  if (
    ui?.title !== undefined &&
    (typeof ui.title !== "string" || !ui.title.trim() || ui.title.length > 100)
  )
    throw new Error("ui.title 必须为 1–100 个字符");
  if (
    ui?.layout !== undefined &&
    ui.layout !== "workspace" &&
    ui.layout !== "fullscreen"
  )
    throw new Error("ui.layout 只支持 workspace 或 fullscreen");
  if (ui?.immersive !== undefined && typeof ui.immersive !== "boolean")
    throw new Error("ui.immersive 必须是布尔值");
  return ui;
}

export function uiSource(project) {
  return `import React from "react";
import { createRoot } from "react-dom/client";
import App from ${JSON.stringify(project.uiEntry)};
const root = document.createElement("div");
root.id = ${JSON.stringify(productId("-app-root"))};
root.style.height = "100%";
document.body.append(root);
createRoot(root).render(React.createElement(React.StrictMode, null, React.createElement(App)));`;
}
