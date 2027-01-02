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
  "appearance.read",
  "embedded-views",
]);

export function packageErrors(manifest) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    return ["应用 package.json 必须是 JSON 对象。"];
  const problems = [];
  const name = typeof manifest.name === "string" ? manifest.name.trim() : "";
  if (!PACKAGE_NAME.test(name) || name.length > 214 || name !== manifest.name)
    problems.push("name 必须是安全且不含首尾空格的 npm 包名。");
  if (manifest.type !== "module") problems.push('type 必须是 "module"。');
  if (manifest[PRODUCT_KEYS.pluginManifest] !== undefined)
    problems.push(
      `使用 ${PRODUCT_CONFIG.files.pluginConfig} 的项目不应在 package.json 重复声明 ${PRODUCT_NAMESPACE}`,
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

export const categoryOf = (config) =>
  config.category ??
  (config.app
    ? "application"
    : config.contributes || config.tools || config.skills
      ? "extension"
      : "service");

export function validateConfig(config) {
  if (!config || typeof config !== "object" || Array.isArray(config))
    throw new Error(
      `${PRODUCT_CONFIG.files.pluginConfig} 必须默认导出应用配置`,
    );
  const allowed = [
    "displayName",
    "category",
    "defaultEnabled",
    "permissions",
    "agentAccess",
    "app",
    "entry",
    "tools",
    "skills",
    "services",
    "projectBuilds",
    "references",
    "requires",
    "optional",
    "contributes",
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
    config.category !== undefined &&
    !["application", "extension", "service"].includes(config.category)
  )
    throw new Error("category 必须是 application、extension 或 service");
  if (config.category === "application" && !config.app)
    throw new Error("application 类型必须声明 app 页面");
  if (
    config.contributes !== undefined &&
    (!config.contributes ||
      typeof config.contributes !== "object" ||
      !config.contributes.modules)
  )
    throw new Error("contributes 必须声明 modules");
  for (const key of ["entry", "tools", "skills", "services", "references"]) {
    if (
      config[key] !== undefined &&
      (typeof config[key] !== "string" || !config[key].startsWith("./plugin/"))
    )
      throw new Error(key + " 必须位于 ./plugin/ 内");
  }
  if (config.entry && (config.tools || config.skills))
    throw new Error("entry 和 tools/skills 只能选择一种注册方式");
  if (config.projectBuilds !== undefined) {
    const tools = config.projectBuilds;
    if (
      !config.entry ||
      !tools ||
      Object.keys(tools).length !== 2 ||
      [tools.read, tools.package].some(
        (tool) => typeof tool !== "string" || !/^[a-z][a-z0-9_]*$/.test(tool),
      ) ||
      tools.read === tools.package
    )
      throw new Error("projectBuilds 需要 entry 和独立的 read、package 工具");
  }
  if (config.references && !config.services)
    throw new Error("references 需要声明 services");
  if (config.services && !config.entry)
    throw new Error("services 需要通过 entry 注册服务实现");
  if (
    !config.app &&
    !config.entry &&
    !config.tools &&
    !config.skills &&
    !config.contributes
  )
    throw new Error("插件至少应声明一种功能或页面");
  if (
    !config.app &&
    (config.requires !== undefined || config.optional !== undefined)
  )
    throw new Error("requires 和 optional 需要 app 页面");
  const seen = new Set();
  for (const key of ["requires", "optional"]) {
    const refs = config[key] === undefined ? [] : config[key];
    if (!Array.isArray(refs)) throw new Error(key + " 必须是数组");
    for (const ref of refs) {
      if (
        !ref ||
        typeof ref.service !== "string" ||
        !/^[a-z][a-z0-9-]*(?:\.[a-z][a-z0-9-]*)+$/.test(ref.service) ||
        !Number.isSafeInteger(ref.major) ||
        ref.major < 1 ||
        !Array.isArray(ref.methods) ||
        ref.methods.length === 0 ||
        ref.methods.some(
          (method) =>
            typeof method !== "string" || !/^[a-z][a-zA-Z0-9_-]*$/.test(method),
        ) ||
        Object.keys(ref).some(
          (k) => !["service", "major", "methods"].includes(k),
        )
      )
        throw new Error(key + " 必须声明服务、主版本和具体方法");
      for (const method of ref.methods) {
        const id = ref.service + "@" + ref.major + "/" + method;
        if (seen.has(id)) throw new Error("服务方法重复：" + id);
        seen.add(id);
      }
    }
  }
  const ui = config.app;
  if (ui === null || ui === false || ui === "" || ui === 0)
    throw new Error("app 配置无效");
  if (
    ui &&
    (typeof ui !== "object" ||
      Array.isArray(ui) ||
      Object.keys(ui).some(
        (key) =>
          !["entry", "title", "layout", "immersive", "icon", "cover"].includes(
            key,
          ),
      ))
  )
    throw new Error("app 配置无效");
  if (
    ui?.title !== undefined &&
    (typeof ui.title !== "string" || !ui.title.trim() || ui.title.length > 100)
  )
    throw new Error("app.title 必须为 1–100 个字符");
  if (
    ui?.layout !== undefined &&
    ui.layout !== "workspace" &&
    ui.layout !== "fullscreen"
  )
    throw new Error("app.layout 只支持 workspace 或 fullscreen");
  if (ui?.immersive !== undefined && typeof ui.immersive !== "boolean")
    throw new Error("app.immersive 必须是布尔值");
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

export function packageManifest(config, uiEntry) {
  return {
    ...((config.entry || config.tools || config.skills || config.services) && {
      app: { version: 1, entry: "./index.js" },
    }),
    displayName: config.displayName,
    category: categoryOf(config),
    contributions: [
      ...(config.app ? ["app"] : []),
      ...(config.entry ? ["runtime"] : []),
      ...(config.tools ? ["tools"] : []),
      ...(config.skills ? ["skills"] : []),
      ...(config.services ? ["services"] : []),
      ...(config.references ? ["references"] : []),
      ...Object.keys(config.contributes?.modules ?? {}),
    ],
    ...(config.requires && { requires: config.requires }),
    ...(config.projectBuilds && { projectBuilds: config.projectBuilds }),
    ...(config.optional && { optional: config.optional }),
    ...(config.app?.icon === undefined ? {} : { icon: config.app?.icon }),
    ...(config.app?.cover === undefined ? {} : { cover: config.app?.cover }),
    defaultEnabled: config.defaultEnabled ?? false,
    permissions: config.permissions,
    ...(config.agentAccess === undefined
      ? {}
      : { agentAccess: config.agentAccess }),
    ...(uiEntry
      ? {
          ui: {
            version: 1,
            kind: "sandbox",
            entry: uiEntry,
            title: config.app?.title ?? config.displayName,
            ...(config.app?.layout === undefined
              ? {}
              : { layout: config.app.layout }),
            ...(config.app?.immersive === undefined
              ? {}
              : { immersive: config.app.immersive }),
          },
        }
      : {}),
  };
}

export function hostSource(project, name) {
  if (project.hostEntry)
    return `export { default } from ${JSON.stringify(project.hostEntry)};`;
  return `${project.toolsEntry ? `import tools from ${JSON.stringify(project.toolsEntry)};` : "const tools = [];"}
${project.skillsEntry ? `import skills from ${JSON.stringify(project.skillsEntry)};` : "const skills = [];"}
import { defineApplication } from "@mewvis/plugin-sdk";
export default defineApplication({ name: ${JSON.stringify(name)}, inject: ${JSON.stringify(
    [
      ...(project.toolsEntry ? ["tools"] : []),
      ...(project.skillsEntry ? ["skills"] : []),
    ],
  )}, apply(ctx) {
  for (const tool of tools) ctx.tools.register(tool);
  for (const skill of skills) ctx.skills.register({ ...skill, source: skill.source ?? "bundled" });
}});`;
}
