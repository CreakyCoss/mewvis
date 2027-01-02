import {
  APP_DISPLAY_NAME,
  PRODUCT_KEYS,
  PRODUCT_NAMESPACE,
  productId,
} from "@mewvis/product-config";

import { projectBuildTools } from "./system.js";
import { pluginDescriptorSchema } from "@mewvis/plugin-contracts";
import {
  validateReferences,
  type PluginReference,
} from "@mewvis/plugin-sdk/references";
import { stat } from "node:fs/promises";
import { root, safePath } from "../../infrastructure/filesystem/paths.js";
import { invalid, nonempty } from "../../shared/validation.js";
import {
  readPluginMetadata,
  parseExtensionPackage,
  resolveExtensionConfig,
  type PluginCatalogRecord,
} from "@mewvis/plugin-host/management";
import { applicationImageEntry } from "../applications/images.js";
import {
  validateServices,
  type ApplicationService,
} from "@mewvis/plugin-sdk/services";
export const pluginPermissions = [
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
];
export type Plugin = Record<string, any> & {
  id: string;
  name: string;
  source: string;
  enabled: boolean;
  permissions: string[];
  services?: unknown;
  projectBuilds?: { read: string; package: string };
  references?: readonly PluginReference[];
};
export async function readPackage(input: string) {
  const { root: path, packageJson } = readPluginMetadata(await root(input));
  return describePackage(path, packageJson);
}

export async function describePackage(
  path: string,
  manifest: Record<string, any>,
  registration?: PluginCatalogRecord,
): Promise<Plugin> {
  const id = nonempty(manifest.name, "name"),
    mewvis = manifest[PRODUCT_KEYS.pluginManifest] ?? {};
  if (!Array.isArray(mewvis.permissions))
    invalid(
      `请为 ${APP_DISPLAY_NAME} 插件声明 ${PRODUCT_NAMESPACE}.permissions，没有额外权限时声明空数组`,
    );
  if (
    mewvis.category !== undefined &&
    !["application", "extension", "service"].includes(mewvis.category)
  )
    invalid("插件分类无效");
  if (
    mewvis.defaultEnabled !== undefined &&
    typeof mewvis.defaultEnabled !== "boolean"
  )
    invalid("插件默认启停状态无效");
  if (mewvis.category === "application" && !mewvis.ui)
    invalid("插件未提供应用页面");
  if (
    mewvis.contributions !== undefined &&
    (!Array.isArray(mewvis.contributions) ||
      mewvis.contributions.some((name: unknown) => typeof name !== "string"))
  )
    invalid("插件模块列表无效");
  if (mewvis.requires !== undefined || mewvis.optional !== undefined) {
    const deps = pluginDescriptorSchema.safeParse({
      schemaVersion: 1,
      packageId: id,
      applicationId: id,
      contributions: [
        {
          kind: "app",
          localId: "page",
          binding: "page",
          requires: mewvis.requires,
          optional: mewvis.optional,
        },
      ],
    });
    if (!deps.success || !mewvis.ui) invalid("插件页面服务依赖无效或重复");
  }
  const list = mewvis.permissions;
  if (
    new Set(list).size !== list.length ||
    list.some((p: unknown) => !pluginPermissions.includes(String(p)))
  )
    invalid(productId(".permissions 无效或重复"));
  async function file(value: string) {
    const p = await safePath(path, value);
    if (!(await stat(p)).isFile()) invalid("应用入口必须是文件");
    return p;
  }

  if (mewvis.app !== undefined && mewvis.app?.version !== 1)
    invalid(`不支持的 ${APP_DISPLAY_NAME} 插件协议版本`);
  if (!mewvis.app && !mewvis.ui && !mewvis.contributes)
    invalid("插件缺少入口或贡献声明");
  const entry = mewvis.app
    ? await file(nonempty(mewvis.app.entry, productId(".app.entry")))
    : undefined;
  const projectBuilds = projectBuildTools(
    id,
    registration?.source ?? "installed",
    mewvis.projectBuilds,
  );
  if (projectBuilds && !entry) invalid("项目构建服务需要运行入口");
  const extension = mewvis.contributes
    ? parseExtensionPackage(path, manifest)
    : undefined;
  if (extension?.modules.ui?.native && registration?.source !== "bundled")
    invalid("只有随宿主发布的插件可以声明原生视图");
  const actions = extension?.modules.ui?.workspace?.actions;
  if (actions && !list.includes("workspace-files"))
    invalid("原生工作区操作需要声明 workspace-files");
  const workspaceEntry = actions
    ? await file("modules/workspace.mjs")
    : undefined;
  const modules = new Set<string>(mewvis.contributions ?? []);
  if (mewvis.ui) modules.add("app");
  if (mewvis.services?.length) modules.add("services");
  if (mewvis.references?.length) modules.add("references");
  for (const name of Object.keys(extension?.modules ?? {})) modules.add(name);
  const capabilities = [
    ...Object.entries(extension?.modules ?? {}).flatMap(([kind, module]) =>
      ("capabilities" in module ? module.capabilities : []).map(
        (capability: string) => `${kind}.${capability}`,
      ),
    ),
    ...[
      ...(extension?.manifest.host?.required ?? []),
      ...(extension?.manifest.host?.optional ?? []),
    ].map((capability) => `host.${capability}`),
  ];
  const config = extension
    ? resolveExtensionConfig(extension.manifest, registration?.config)
    : {};
  return {
    id,
    name: mewvis.displayName ?? extension?.manifest.displayName ?? id,
    icon: applicationImageEntry(mewvis.icon),
    cover: applicationImageEntry(mewvis.cover),
    version: manifest.version ?? "",
    description: manifest.description ?? "",
    source: registration?.source ?? "installed",
    trust:
      registration?.source === "bundled"
        ? "system"
        : registration?.review
          ? "reviewed"
          : "unreviewed",
    workspaceId: registration?.workspaceId,
    enabled: registration?.enabled ?? false,
    defaultEnabled: mewvis.defaultEnabled ?? true,
    path,
    entry,
    workspaceEntry,
    projectBuilds,
    category:
      mewvis.category ??
      (mewvis.ui ? "application" : extension ? "extension" : "service"),
    modules: [...modules],
    capabilities,
    config,
    configSchema: extension?.manifest.configuration?.schema ?? null,
    error: null,
    moduleId: mewvis.contributes?.id,
    hasPage: Boolean(mewvis.ui),
    ui: mewvis.ui
      ? {
          kind: mewvis.ui.kind,
          title: mewvis.ui.title,
          layout: mewvis.ui.layout,
          immersive: mewvis.ui.immersive,
        }
      : null,
    requires: mewvis.requires,
    optional: mewvis.optional,

    permissions: list,
    services: mewvis.services,
    references:
      mewvis.references === undefined
        ? undefined
        : validateReferences(
            mewvis.references,
            validateServices(mewvis.services),
          ),
    agentAccess: mewvis.agentAccess ?? null,
  };
}
export function inspection(plugin: Plugin) {
  const {
    services,
    entry,
    workspaceEntry,
    dataDirectory,
    projectBuilds,
    ...metadata
  } = plugin;
  if (services && (!entry || !plugin.permissions.includes("application-data")))
    invalid("发布只读服务需要 Node 入口和 application-data 权限");
  return {
    ...metadata,
    services: services ? serviceSummaries(validateServices(services)) : [],
  };
}
export function descriptor(application: Plugin) {
  const {
    services,
    entry,
    workspaceEntry,
    dataDirectory,
    projectBuilds,
    ...value
  } = application;
  const available = declarations(application);
  return {
    ...value,
    services: serviceSummaries(available),
    references: activeReferences(application, available),
  };
}
export function activeReferences(
  app: Plugin,
  items: readonly ApplicationService[],
) {
  const enabled = new Set(
    items
      .filter((item) => item.audience.includes("host-chat"))
      .map((item) => item.name),
  );
  return (app.references ?? []).filter(
    (ref) =>
      ref.services.every((name) => enabled.has(name)) &&
      (ref.levels ?? []).every((level) => enabled.has(level.method)),
  );
}

export function trusted(app: Plugin) {
  return (
    app.source === "bundled" ||
    (app.source === "installed" && app.trust === "reviewed")
  );
}
export function declarations(app: Plugin): readonly ApplicationService[] {
  if (
    !app.enabled ||
    !trusted(app) ||
    !app.permissions.includes("application-data") ||
    !app.services
  )
    return [];
  try {
    return validateServices(app.services).filter(
      (item) => item.defaultEnabled !== false,
    );
  } catch {
    // Invalid metadata from one app must not hide other providers or expose a partial declaration.
    return [];
  }
}

export function serviceSummaries(items: readonly ApplicationService[]) {
  return items.map(({ name, label, description, audience }) => ({
    name,
    label,
    description,
    audience,
  }));
}
