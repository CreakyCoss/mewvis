import {
  APP_DISPLAY_NAME,
  PRODUCT_KEYS,
  PRODUCT_NAMESPACE,
  productDataName,
  productId,
} from "@mewvis/product-config";
import * as fs from "node:fs/promises";
import { join, basename, relative, dirname } from "node:path";
import {
  exists,
  root,
  safePath,
  under,
} from "../../infrastructure/filesystem/paths.js";
import {
  jsonOptional,
  jsonWrite,
} from "../../infrastructure/filesystem/json.js";
import { invalid, nonempty, ServiceError } from "../../shared/validation.js";
import { applicationImageEntry } from "./images.js";

export function applicationDirectory(root: string, id: string) {
  const component = (s: string) =>
    [...Buffer.from(s)]
      .map((b, i) =>
        ((b >= 97 && b <= 122) ||
          (b >= 48 && b <= 57) ||
          b === 45 ||
          b === 95) &&
        !(
          i === 0 &&
          /^(data|packages|pnpm-store|con|prn|aux|nul|com[1-9]|lpt[1-9])$/.test(
            s,
          )
        )
          ? String.fromCharCode(b)
          : "%" + b.toString(16).padStart(2, "0"),
      )
      .join("");
  const scoped = /^@([^/]+)\/([^/]+)$/.exec(id);
  const parts = scoped
    ? ["@" + component(scoped[1]), component(scoped[2])]
    : [component(id)];
  if (!id || parts.some((p) => p.length > 200))
    return join(
      root,
      ".ids",
      ...(id
        ? Buffer.from(id)
            .toString("hex")
            .match(/.{1,96}/g)!
        : ["empty"]),
    );
  return join(root, ...parts);
}
const permissions = [
  "network",
  "application-data",
  "application-workspaces",
  "workspace-files",
  "open-external",
  "process",
  "chat",
  "chat-knowledge",
  "embedded-views",
];
export type Application = Record<string, any>;
export async function assertApplicationPath(base: string, path: string) {
  let current = path;
  while (current !== dirname(base)) {
    if (await exists(current)) {
      const s = await fs.lstat(current);
      if (s.isSymbolicLink()) invalid("应用路径不能包含符号链接");
    }
    if (current === dirname(current)) break;
    current = dirname(current);
  }
}

export async function readPackage(
  path: string,
  source = "installed",
): Promise<Application> {
  path = await root(path);
  const manifest = await jsonOptional(join(path, "package.json"));
  if (!manifest) invalid("应用缺少 package.json");
  const id = nonempty(manifest.name, "name"),
    mewvis = manifest[PRODUCT_KEYS.applicationManifest] ?? {},
    declared = Array.isArray(mewvis.permissions);
  if (mewvis.permissions != null && !declared)
    invalid(productId(".permissions 必须是数组"));
  const list = mewvis.permissions ?? [];
  if (
    new Set(list).size !== list.length ||
    list.some((p: unknown) => !permissions.includes(String(p)))
  )
    invalid(productId(".permissions 无效或重复"));
  async function file(value: string) {
    const p = await safePath(path, value);
    if (!(await fs.stat(p)).isFile()) invalid("应用入口必须是文件");
    return p;
  }
  let runtimeKind: string,
    entry = "";
  let patchPath: string | null = null;
  if (manifest.dsh?.bundle?.patch)
    patchPath = await file(manifest.dsh.bundle.patch);
  if (mewvis.app) {
    if (mewvis.app.version !== 1)
      invalid(`不支持的 ${APP_DISPLAY_NAME} 应用协议版本`);
    runtimeKind = PRODUCT_KEYS.applicationManifest;
    entry = await file(nonempty(mewvis.app.entry, productId(".app.entry")));
  } else if (patchPath) {
    runtimeKind = "dsh";
    const resolveExport = (value: any): string | undefined =>
      typeof value === "string"
        ? value
        : value && typeof value === "object"
          ? resolveExport(
              value["."] ?? value.import ?? value.default ?? value.require,
            )
          : undefined;
    const main = manifest.main ?? resolveExport(manifest.exports);
    if (main) entry = await file(main);
  } else invalid(`应用缺少 ${PRODUCT_NAMESPACE}.app 或 DSH bundle 声明`);
  const permissionStatus = declared
    ? "declared"
    : runtimeKind === PRODUCT_KEYS.applicationManifest
      ? productId("-upgrade-required")
      : "dsh-unsupported";
  return {
    id,
    name: mewvis.displayName ?? id,
    icon: applicationImageEntry(mewvis.icon),
    cover: applicationImageEntry(mewvis.cover),
    version: manifest.version ?? "",
    description: manifest.description ?? "",
    source,
    enabled: false,
    defaultEnabled: mewvis.defaultEnabled ?? false,
    path,
    runtimeKind,
    entry,
    patchPath,
    compatibility: patchPath ? [{ adapter: "dsh" }] : [],
    permissions: list,
    agentAccess: mewvis.agentAccess ?? null,
    permissionStatus,
    origin: await jsonOptional(join(path, productDataName("-origin.json"))),
  };
}
export function descriptor(application: Application) {
  const { patchPath, ...value } = application;
  return value;
}
// The host sends user-selected directories and project source directly to this service.
// Its identity must stay bound to the bundled implementation.
export const projectServiceId = "@mewvis/application-projects";
export const projectScope = "@mewvis-project/";
export function installable(a: Application) {
  if (a.id.startsWith(projectScope))
    invalid("本地应用项目的身份不能被安装包占用");
  if (a.id === projectServiceId && a.source !== "bundled")
    invalid("本地应用项目服务是宿主保留的内置应用，不能通过外部包替换");
  if (a.permissionStatus === productId("-upgrade-required"))
    invalid(
      `请为 ${APP_DISPLAY_NAME} 应用声明 ${PRODUCT_NAMESPACE}.permissions，没有额外权限时声明空数组`,
    );
}
export async function copyPackage(
  source: string,
  dest: string,
  includeDependencies = false,
) {
  let bytes = 0,
    count = 0;
  async function copy(from: string, to: string) {
    for (const e of await fs.readdir(from, { withFileTypes: true })) {
      if (
        e.name === ".git" ||
        (!includeDependencies && e.name === "node_modules")
      )
        continue;
      const p = join(from, e.name),
        q = join(to, e.name);
      if (e.isSymbolicLink()) invalid("应用安装包不能包含符号链接");
      if (++count > (includeDependencies ? 100000 : 20000))
        invalid("应用文件数量超过限制");
      if (e.isDirectory()) {
        await fs.mkdir(q);
        await copy(p, q);
      } else if (e.isFile()) {
        const s = await fs.stat(p);
        bytes += s.size;
        if (bytes > (includeDependencies ? 768 : 256) * 1024 * 1024)
          invalid("应用大小超过限制");
        await fs.copyFile(p, q, fs.constants.COPYFILE_EXCL);
      } else invalid("应用包不能包含特殊文件");
    }
  }
  await copy(source, dest);
}
export class Packages {
  // UI-only project runtimes have no package path, and are never loaded into Node.
  readonly projects = new Map<string, Application>();
  constructor(
    readonly path: string,
    private bundled?: string,
  ) {}
  async registry() {
    await assertApplicationPath(this.path, join(this.path, "registry.json"));
    const registry = (await jsonOptional(join(this.path, "registry.json"))) ?? {
      schemaVersion: 1,
      enabled: {},
    };
    if (
      registry.schemaVersion !== 1 ||
      !registry.enabled ||
      typeof registry.enabled !== "object"
    )
      invalid("应用登记格式无效");
    return registry;
  }
  async list(): Promise<Application[]> {
    const found = new Map<string, Application>();
    const bundledOrder = new Map<string, number>();
    if (this.bundled && (await exists(this.bundled))) {
      const registry = await jsonOptional(join(this.bundled, "registry.json"));
      const names = registry?.applications ?? [];
      if (
        !Array.isArray(names) ||
        names.some((name: unknown) => typeof name !== "string") ||
        new Set(names).size !== names.length
      )
        invalid("内置应用登记格式无效");
      const order = new Map<string, number>(
        names.map((name: string, index: number) => [name, index]),
      );
      for (const e of await fs.readdir(this.bundled, { withFileTypes: true })) {
        if (e.isDirectory() && !e.name.startsWith(".")) {
          const p = await readPackage(join(this.bundled, e.name), "bundled");
          found.set(p.id, p);
          const index = order.get(e.name);
          if (index !== undefined) bundledOrder.set(p.id, index);
        }
      }
    }
    const scan = async (path: string, depth = 0) => {
      if (!(await exists(path)) || depth > 20) return;
      for (const e of await fs.readdir(path, { withFileTypes: true })) {
        if (e.isSymbolicLink()) continue;
        if (!e.isDirectory() || (e.name.startsWith(".") && e.name !== ".ids"))
          continue;
        const child = join(path, e.name);
        if (await exists(join(child, "package", "package.json"))) {
          const p = await readPackage(join(child, "package"));
          if (applicationDirectory(this.path, p.id) !== child)
            invalid("应用 ID 与安装目录不一致");
          if (p.id !== projectServiceId && !p.id.startsWith(projectScope))
            found.set(p.id, p);
        } else if (
          e.name.startsWith("@") ||
          e.name === ".ids" ||
          path.includes("/.ids")
        )
          await scan(child, depth + 1);
      }
    };
    await scan(this.path);
    const r = await this.registry();
    return [...found.values()]
      .map((p): Application => ({
        ...p,
        dataDirectory: applicationDirectory(this.path, p.id),
        enabled:
          p.permissionStatus !== productId("-upgrade-required") &&
          (r.enabled[p.id] ?? p.defaultEnabled),
      }))
      .sort(
        (a, b) =>
          (bundledOrder.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
            (bundledOrder.get(b.id) ?? Number.MAX_SAFE_INTEGER) ||
          a.id.localeCompare(b.id),
      );
  }
  async activeApplications() {
    return [...(await this.list()), ...this.projects.values()];
  }
  async get(id: unknown) {
    if (typeof id === "string" && id.startsWith(projectScope)) {
      await this.authorize(projectServiceId);
      const project = this.projects.get(id);
      if (!project) throw new ServiceError(404, "NOT_FOUND", "项目尚未运行");
      return project;
    }
    const value = (await this.list()).find(
      (p) => p.id === nonempty(id, "applicationId"),
    );
    if (!value) throw new ServiceError(404, "NOT_FOUND", "应用不存在");
    return value;
  }
  async authorize(id: unknown, permission?: string) {
    const p = await this.get(id);
    if (
      !p.enabled ||
      p.permissionStatus !== "declared" ||
      (permission && !p.permissions.includes(permission))
    )
      throw new ServiceError(
        403,
        "PERMISSION_DENIED",
        "应用未启用或未声明所需权限",
      );
    return p;
  }
  async enable(id: unknown, enabled: boolean): Promise<Application> {
    const p = await this.get(id);
    if (p.source === "project") invalid("项目运行状态由应用编辑器管理");
    if (typeof enabled !== "boolean") invalid("enabled 必须是布尔值");
    if (enabled) installable(p);
    const r = await this.registry();
    Object.defineProperty(r.enabled, p.id, {
      value: enabled,
      enumerable: true,
      configurable: true,
      writable: true,
    });
    await jsonWrite(join(this.path, "registry.json"), r);
    return { ...p, enabled };
  }
  async install(source: string, enable?: boolean, dependencies = false) {
    const p = await readPackage(source);
    installable(p);
    const namespace = applicationDirectory(this.path, p.id),
      dest = join(namespace, "package");
    await assertApplicationPath(this.path, dest);
    if (
      relative(source, namespace) === "" ||
      !relative(source, namespace).startsWith("..")
    )
      invalid("应用源目录不能包含安装目录");
    if (await exists(dest))
      throw new ServiceError(409, "CONFLICT", "应用已安装");
    await fs.mkdir(namespace, { recursive: true });
    const stage = await fs.mkdtemp(join(namespace, ".install-"));
    try {
      await copyPackage(source, stage, dependencies);
      await readPackage(stage);
      await fs.rename(stage, dest);
      try {
        return await this.enable(
          p.id,
          p.runtimeKind === PRODUCT_KEYS.applicationManifest &&
            (enable ?? true),
        );
      } catch (error) {
        await fs.rm(dest, { recursive: true, force: true });
        throw error;
      }
    } finally {
      await fs.rm(stage, { recursive: true, force: true });
    }
  }
  async remove(id: unknown) {
    const p = await this.get(id);
    if (p.source !== "installed") invalid("内置应用不能移除");
    const expected = join(applicationDirectory(this.path, p.id), "package");
    await assertApplicationPath(this.path, expected);
    if (p.path !== expected) invalid("应用安装路径异常");
    const registry = await this.registry();
    delete registry.enabled[p.id];
    const tomb = expected + ".remove";
    if (await exists(tomb))
      throw new ServiceError(409, "CONFLICT", "上次应用移除尚未清理");
    await fs.rename(expected, tomb);
    try {
      await jsonWrite(join(this.path, "registry.json"), registry);
    } catch (e) {
      await fs.rename(tomb, expected);
      throw e;
    }
    await fs.rm(tomb, { recursive: true });
    return { id: p.id, path: expected };
  }
}
