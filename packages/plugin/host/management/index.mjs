import { PRODUCT_KEYS } from "@mewvis/product-config";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { withFileLock, writeFileAtomic } from "../storage.mjs";
import { Ajv } from "ajv";
import manifestSchema from "../manifest.schema.json" with { type: "json" };

import uiContributionSchema from "../ui/protocol/contribution.schema.json" with { type: "json" };

const ajv = new Ajv({ allErrors: true });
ajv.addSchema(uiContributionSchema);
const validateManifest = ajv.compile(manifestSchema);
const idPattern = "^(@[a-zA-Z0-9_~.-]+/)?[a-zA-Z0-9_~.-]+$";
const risks = {
  type: "object",
  additionalProperties: { enum: ["low", "medium", "high"] },
};
const fields = {
  path: { type: "string", minLength: 1 },
  enabled: { type: "boolean" },
  config: { type: "object" },
  toolRisks: risks,
  commandRisks: risks,
};
const { path: _path, ...overrideFields } = fields;
const validateRegistration = ajv.compile({
  type: "object",
  required: ["path"],
  additionalProperties: false,
  properties: fields,
});
const validateSettings = ajv.compile({
  type: "object",
  required: ["version", "packages"],
  additionalProperties: false,
  properties: {
    version: { const: 1 },
    bundled: {
      type: "object",
      propertyNames: { pattern: idPattern },
      additionalProperties: {
        type: "object",
        additionalProperties: false,
        properties: overrideFields,
      },
    },
    packages: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "path", "enabled"],
        additionalProperties: false,
        properties: {
          ...fields,
          id: { type: "string", pattern: idPattern },
          moduleId: { type: "string" },
          review: { type: "string", pattern: "^[a-f0-9]{64}$" },
          workspaceId: { type: "string", minLength: 1 },
        },
      },
    },
  },
});
function assertValid(validate, value, label) {
  if (!validate(value))
    throw new Error(`${label}：${ajv.errorsText(validate.errors)}`);
}
function jsonClone(value) {
  const ancestors = new Set();
  const check = (item) => {
    if (item === null || typeof item === "string" || typeof item === "boolean")
      return;
    if (typeof item === "number" && Number.isFinite(item)) return;
    if (typeof item !== "object" || ancestors.has(item))
      throw new Error("插件配置必须为有限、无循环的 JSON 数据");
    if (
      !Array.isArray(item) &&
      ![Object.prototype, null].includes(Object.getPrototypeOf(item))
    )
      throw new Error("插件配置必须为 JSON 对象");
    ancestors.add(item);
    for (const child of Object.values(item)) check(child);
    ancestors.delete(item);
  };
  check(value);
  return structuredClone(value);
}
function absolute(path) {
  if (typeof path !== "string" || !isAbsolute(path))
    throw new Error("插件路径必须为绝对路径");
  return path;
}
function contained(root, path) {
  const rel = relative(root, path);
  if (
    !rel ||
    rel === ".." ||
    rel.startsWith("../") ||
    rel.startsWith("..\\") ||
    isAbsolute(rel)
  )
    throw new Error("插件入口必须位于包内");
  return path;
}
export function resolveExtensionConfig(manifest, input = {}) {
  const config = jsonClone({
    ...manifest.configuration?.defaults,
    ...jsonClone(input),
  });
  if (manifest.configuration)
    assertValid(
      new Ajv({ allErrors: true }).compile(manifest.configuration.schema),
      config,
      "插件配置无效",
    );
  else if (Object.keys(config).length) throw new Error("插件未声明配置 schema");
  return config;
}

/** Metadata-only: never import plugin code in the package manager or main host. */

export function readPluginMetadata(path) {
  const root = realpathSync(absolute(path));
  const manifestPath = contained(
    root,
    realpathSync(resolve(root, "package.json")),
  );
  const packageJson = JSON.parse(readFileSync(manifestPath, "utf8"));
  return { root, packageJson };
}

export function readExtensionPackage(
  path,
  { decode = (value) => value, ...options } = {},
) {
  const { root, packageJson } = readPluginMetadata(path);
  return parseExtensionPackage(root, decode(packageJson), options);
}

export function parseExtensionPackage(
  root,
  packageJson,
  { checkEntry = true, module } = {},
) {
  assertValid(validateManifest, packageJson, "插件清单无效或能力尚不支持");
  const manifest = packageJson[PRODUCT_KEYS.pluginManifest].contributes;
  const modules = {};
  const paths = new Set();
  for (const [kind, declaration] of Object.entries(manifest.modules)) {
    const path = declaration.entry;
    if (path === undefined) {
      modules[kind] = { ...declaration };
      continue;
    }
    if (isAbsolute(path) || path.includes("\\") || !/\.m?js$/.test(path))
      throw new Error("插件入口必须为包内相对 ESM .js/.mjs 路径");
    let entry = contained(root, resolve(root, path));
    if (checkEntry && (!module || module === kind)) {
      entry = contained(root, realpathSync(entry));
      if (!statSync(entry).isFile()) throw new Error("插件入口不是文件");
    }
    if (paths.has(entry)) throw new Error("不同插件模块不能共享入口文件");
    paths.add(entry);
    modules[kind] = { ...declaration, entry };
  }
  if (
    modules.ui &&
    new Set(modules.ui.contributions.map((panel) => panel.id)).size !==
      modules.ui.contributions.length
  )
    throw new Error("插件 UI 贡献 ID 重复");
  if (
    modules.ui?.native &&
    modules.ui.contributions.some((panel) => panel.id !== panel.view.id)
  )
    throw new Error("原生侧栏贡献与视图必须使用相同的局部 ID");
  for (const action of modules.ui?.contributions.filter(
    (item) => item.type === "action",
  ) ?? []) {
    if (
      !modules.ui.contributions.some(
        (item) =>
          item.id === action.trigger.id &&
          item.type === "dialog" &&
          item.slot === "session.dialog",
      )
    )
      throw new Error(`操作入口 ${action.id} 必须指向同插件声明的会话弹窗`);
  }
  // Compile schema now, but required configuration may be supplied at registration time.
  if (manifest.configuration)
    new Ajv({ allErrors: true }).compile(manifest.configuration.schema);
  return { root, modules, manifest, packageJson };
}

function agentSources(pkg, registration) {
  if (!pkg.modules.agent) return [];
  return [
    {
      id: pkg.manifest.id,
      entry: pkg.modules.agent.entry,
      capabilities: pkg.modules.agent.capabilities,
      host: pkg.manifest.host,
      config: resolveExtensionConfig(pkg.manifest, registration.config),
      ...(registration.toolRisks && { toolRisks: registration.toolRisks }),
      ...(registration.commandRisks && {
        commandRisks: registration.commandRisks,
      }),
    },
  ];
}

export function resolveExtensionPackages(packages) {
  const ids = new Set();
  return packages.flatMap((registration) => {
    assertValid(validateRegistration, registration, "插件注册信息无效");
    absolute(registration.path);
    if (registration.enabled === false) return [];
    const pkg = readExtensionPackage(registration.path, { module: "agent" });
    const { id } = pkg.manifest;
    if (ids.has(id)) throw new Error(`重复插件：${id}`);
    ids.add(id);
    return agentSources(pkg, registration);
  });
}

export function readPluginSettings(path) {
  absolute(path);
  let document;
  try {
    document = JSON.parse(readFileSync(path, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return { version: 1, packages: [] };
    throw error;
  }
  assertValid(validateSettings, document, "插件设置无效");
  const ids = new Set();
  for (const item of document.packages) {
    absolute(item.path);
    if (ids.has(item.id)) throw new Error(`重复插件：${item.id}`);
    ids.add(item.id);
  }
  return document;
}

// The package name owns settings. A contribution ID only namespaces commands and views.
function metadata(path, bundled = false) {
  const { root, packageJson } = readPluginMetadata(path);
  const plugin = packageJson[PRODUCT_KEYS.pluginManifest];
  const id = packageJson.name;
  if (
    typeof id !== "string" ||
    !new RegExp(idPattern).test(id) ||
    !plugin ||
    (!plugin.app && !plugin.ui && !plugin.contributes)
  )
    throw new Error(`插件清单无效：${root}`);
  if (!bundled && plugin.contributes?.modules?.ui?.native)
    throw new Error("只有随宿主发布的插件可以声明原生视图");
  const moduleId = plugin.contributes?.id;
  return { path: root, id, ...(moduleId && { moduleId }), packageJson };
}

function bundledRecords(bundledPath) {
  if (!bundledPath) return [];
  let entries;
  try {
    entries = readdirSync(absolute(bundledPath), { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
  const directories = new Set(
    entries
      .filter((entry) => entry.isDirectory() && !entry.name.startsWith("."))
      .map((entry) => entry.name),
  );
  let names = [...directories].sort();
  try {
    const { plugins } = JSON.parse(
      readFileSync(resolve(bundledPath, "registry.json"), "utf8"),
    );
    if (
      !Array.isArray(plugins) ||
      plugins.some((item) => !directories.has(item?.name))
    )
      throw new Error("内置插件登记格式无效");
    names = plugins.map((item) => item.name);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  return names.map((name) => {
    const record = metadata(resolve(bundledPath, name), true);
    return {
      ...record,
      enabled:
        record.packageJson[PRODUCT_KEYS.pluginManifest].defaultEnabled ?? true,
      source: "bundled",
    };
  });
}

function checkDuplicates(records) {
  const ids = new Set();
  const modules = new Set();
  for (const { id, moduleId } of records) {
    if (ids.has(id)) throw new Error(`重复插件：${id}`);
    ids.add(id);
    if (moduleId) {
      if (modules.has(moduleId)) throw new Error(`重复模块：${moduleId}`);
      modules.add(moduleId);
    }
  }
  return records;
}

// Catalog lookups occur on the storage hot path. Reuse only unchanged file
// digests, including inode and ctime so replacing a file invalidates the cache.
const fileHashes = new Map();
function fileDigest(file, info) {
  const revision = [
    info.dev,
    info.ino,
    info.size,
    info.ctimeNs,
    info.mtimeNs,
  ].join(":");
  const previous = fileHashes.get(file);
  if (previous?.revision === revision) return previous.digest;
  const digest = createHash("sha256").update(readFileSync(file)).digest();
  if (fileHashes.size >= 20000) fileHashes.clear();
  fileHashes.set(file, { revision, digest });
  return digest;
}
/** Hash the same portable file set that the installer copies. Never follow links. */
export function packageDigest(root) {
  const hash = createHash("sha256");
  let bytes = 0,
    count = 0;
  const walk = (prefix) => {
    const entries = readdirSync(resolve(root, prefix), {
      withFileTypes: true,
    }).sort((a, b) => (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
    for (const entry of entries) {
      if (entry.name === ".git" || entry.name === "node_modules") continue;
      if (++count > 20000) throw new Error("插件文件数量超过限制");
      const name = prefix + entry.name;
      if (entry.isDirectory()) {
        walk(name + "/");
        continue;
      }
      if (!entry.isFile()) throw new Error("插件不能包含符号链接或特殊文件");
      const file = resolve(root, name);
      const info = statSync(file, { bigint: true });
      const size = Number(info.size);
      bytes += size;
      if (bytes > 256 * 1024 * 1024) throw new Error("插件大小超过限制");
      hash.update(JSON.stringify([name, size])).update(fileDigest(file, info));
    }
  };
  walk("");
  return hash.digest("hex");
}
function catalog(document, options) {
  return checkDuplicates([
    ...bundledRecords(options.bundledPath).map((record) => ({
      ...record,
      ...(document.bundled && Object.hasOwn(document.bundled, record.id)
        ? document.bundled[record.id]
        : {}),
    })),
    ...document.packages.map((record) => {
      const item = { ...record, source: "installed" };
      try {
        if (record.review && record.review !== packageDigest(record.path))
          throw new Error("已审核的插件内容发生变化，请重新安装");
        const current = metadata(record.path);
        if (
          current.id !== record.id ||
          current.moduleId !== record.moduleId ||
          current.path !== record.path
        )
          throw new Error(`插件身份已改变：${record.id}`);
        return { ...item, packageJson: current.packageJson };
      } catch (error) {
        // Broken local packages must remain visible, removable and safe to disable.
        return {
          ...item,
          ...(record.review && { enabled: false }),
          error: error.message,
        };
      }
    }),
  ]);
}

function validateConfiguration(record) {
  if (record.error) throw new Error(record.error);
  if (!record.packageJson[PRODUCT_KEYS.pluginManifest].contributes) {
    if (record.config !== undefined) throw new Error("插件未声明配置");
    return;
  }
  const pkg = parseExtensionPackage(record.path, record.packageJson);
  resolveExtensionConfig(pkg.manifest, record.config);
}

export function loadPluginAgentSources(path, options = {}) {
  const document = path
    ? readPluginSettings(path)
    : { version: 1, packages: [] };
  return catalog(document, options).flatMap((record) => {
    if (!record.enabled || !record.moduleId) return [];
    if (record.error) throw new Error(record.error);
    const pkg = parseExtensionPackage(record.path, record.packageJson, {
      module: "agent",
    });
    return agentSources(pkg, record);
  });
}

/** Metadata and settings only. Mutations never alter an in-flight run. */
export function createPluginRegistry(settingsPath, managerOptions = {}) {
  absolute(settingsPath);
  const update = async (mutate) => {
    await mkdir(dirname(settingsPath), { recursive: true });
    return withFileLock(settingsPath, async () => {
      const document = readPluginSettings(settingsPath);
      const value = mutate(document.packages, document);
      assertValid(validateSettings, document, "插件设置无效");
      await writeFileAtomic(
        settingsPath,
        JSON.stringify(document, null, 2) + "\n",
        { mode: 0o600, dirMode: 0o700 },
      );
      return structuredClone(value);
    });
  };
  return {
    list: () => catalog(readPluginSettings(settingsPath), managerOptions),
    resolve: () => loadPluginAgentSources(settingsPath, managerOptions),
    async add(path, options = {}, approval = {}) {
      const registration = { ...options, path };
      assertValid(validateRegistration, registration, "插件注册信息无效");

      const { packageJson, ...identity } = metadata(path);
      const record = {
        ...registration,
        ...identity,
        ...(approval.review && { review: approval.review }),
        ...(approval.workspaceId && { workspaceId: approval.workspaceId }),
        enabled: options.enabled ?? true,
      };
      validateConfiguration({ ...record, packageJson });
      return update((items, document) => {
        if (record.workspaceId) {
          const previous = items.findIndex(
            (item) => item.workspaceId === record.workspaceId,
          );
          if (previous !== -1) {
            if (items[previous].id !== record.id)
              throw new Error("项目已绑定其他插件名称");
            record.enabled = items[previous].enabled;
            items.splice(previous, 1);
          }
        }
        checkDuplicates([...catalog(document, managerOptions), record]);
        items.push(record);
        return record;
      });
    },
    configure(id, patch) {
      assertValid(
        validateRegistration,
        { ...patch, path: "/placeholder" },
        "插件注册信息无效",
      );
      if (Object.hasOwn(patch, "path"))
        throw new Error("configure 不允许替换插件路径");
      return update((items, document) => {
        const current = catalog(document, managerOptions).find(
          (item) => item.id === id,
        );
        if (!current) throw new Error(`插件未注册：${id}`);
        const next = { ...current, ...patch };
        if (next.enabled || Object.hasOwn(patch, "config"))
          validateConfiguration(next);
        if (current.source === "bundled") {
          document.bundled ??= {};
          const previous = Object.hasOwn(document.bundled, id)
            ? document.bundled[id]
            : {};
          Object.defineProperty(document.bundled, id, {
            value: { ...previous, ...patch },
            enumerable: true,
            configurable: true,
          });
        } else {
          Object.assign(
            items.find((item) => item.id === id),
            patch,
          );
        }
        return next;
      });
    },
    async remove(id) {
      await update((items) => {
        if (
          bundledRecords(managerOptions.bundledPath).some(
            (item) => item.id === id,
          )
        )
          throw new Error(`内置插件不能移除，请停用：${id}`);
        const index = items.findIndex((item) => item.id === id);
        if (index < 0) throw new Error(`插件未注册：${id}`);
        items.splice(index, 1);
        return null;
      });
    },
  };
}
