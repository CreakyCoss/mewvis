import { PluginInstances } from "./instances.js";
import { reservedNamespace, systemProvider } from "./system.js";
import { Serial } from "../../shared/serial.js";
import * as fs from "node:fs/promises";
import { join, relative, dirname } from "node:path";
import { exists } from "../../infrastructure/filesystem/paths.js";
import { invalid, nonempty, ServiceError } from "../../shared/validation.js";
import {
  createPluginRegistry,
  packageDigest,
  type PluginCatalogRecord,
} from "@mewvis/plugin-host/management";
import {
  readPackage,
  describePackage,
  inspection,
  type Plugin,
} from "./manifest.js";
import { pluginSettingsPath } from "../../config/runtime.js";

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

function installable(a: Plugin) {
  if (
    reservedNamespace(a.id) ||
    (systemProvider(a.id) && a.source !== "bundled")
  )
    invalid("宿主保留的插件或实例身份不能被安装包占用");
}
async function copyPackage(source: string, dest: string) {
  let bytes = 0,
    count = 0;
  async function copy(from: string, to: string) {
    for (const e of await fs.readdir(from, { withFileTypes: true })) {
      if (e.name === ".git" || e.name === "node_modules") continue;
      const p = join(from, e.name),
        q = join(to, e.name);
      if (e.isSymbolicLink()) invalid("应用安装包不能包含符号链接");
      if (++count > 20_000) invalid("应用文件数量超过限制");
      if (e.isDirectory()) {
        await fs.mkdir(q);
        await copy(p, q);
      } else if (e.isFile()) {
        const s = await fs.stat(p);
        bytes += s.size;
        if (bytes > 256 * 1024 * 1024) invalid("应用大小超过限制");
        await fs.copyFile(p, q, fs.constants.COPYFILE_EXCL);
      } else invalid("应用包不能包含特殊文件");
    }
  }
  await copy(source, dest);
}

export class PluginRegistry {
  readonly serial = new Serial();
  readonly instances = new PluginInstances();
  private readonly records: ReturnType<typeof createPluginRegistry>;
  constructor(
    readonly path: string,
    bundledPath?: string,
  ) {
    this.records = createPluginRegistry(pluginSettingsPath(dirname(path)), {
      bundledPath,
    });
  }
  private async describe(record: PluginCatalogRecord): Promise<Plugin> {
    const dataDirectory = applicationDirectory(this.path, record.id);
    try {
      if (!record.packageJson) invalid(record.error ?? "无法读取插件清单");
      if (record.source === "installed") {
        await assertApplicationPath(this.path, join(dataDirectory, "package"));
        if (record.path !== (await fs.realpath(join(dataDirectory, "package"))))
          invalid("插件安装路径异常");
      }
      const plugin = await describePackage(
        record.path,
        record.packageJson,
        record,
      );
      installable(plugin);
      return { ...plugin, dataDirectory };
    } catch (error) {
      return {
        id: record.id,
        name: record.id,
        source: record.source,
        path: record.path,
        enabled: record.enabled,
        category: "extension",
        version: "",
        description: "",
        permissions: [],
        hasPage: false,
        modules: [],
        capabilities: [],
        config: {},
        configSchema: null,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  }
  registrations() {
    return this.records.list();
  }
  async list(): Promise<Plugin[]> {
    return Promise.all(
      this.records.list().map((record) => this.describe(record)),
    );
  }
  async activeApplications() {
    return [
      ...(await this.list()).filter((p) => !p.error),
      ...this.instances.values(),
    ];
  }
  async get(id: unknown) {
    const key = nonempty(id, "applicationId");
    const instance = this.instances.get(key);
    if (instance) {
      const owner = await this.authorize(instance.owner);
      if (owner.source !== "bundled") invalid("插件实例提供者不可用");
      return instance.plugin;
    }
    if (reservedNamespace(key))
      throw new ServiceError(404, "NOT_FOUND", "插件实例尚未运行");
    const record = this.registrations().find((item) => item.id === key);
    if (!record) throw new ServiceError(404, "NOT_FOUND", "插件不存在");
    return this.describe(record);
  }
  async authorize(id: unknown, permission?: string) {
    const p = await this.get(id);
    if (
      p.error ||
      !p.enabled ||
      (permission && !p.permissions.includes(permission))
    )
      throw new ServiceError(
        403,
        "PERMISSION_DENIED",
        "应用未启用或未声明所需权限",
      );
    return p;
  }

  async configure(
    id: string,
    patch: Parameters<typeof this.records.configure>[1],
  ) {
    const p = await this.get(id);
    if (this.instances.get(id)) invalid("临时实例的运行状态由提供者管理");
    if (patch.enabled && p.error) invalid(p.error);
    const record = await this.records.configure(id, patch);
    return this.describe(record);
  }
  async inspect(source: string) {
    const review = packageDigest(await fs.realpath(source));
    const plugin = await readPackage(source);
    installable(plugin);
    if (review !== packageDigest(plugin.path))
      invalid("安装包已变更，请重新检查");
    return { plugin: inspection(plugin), review };
  }
  async install(
    source: string,
    enabled = true,
    review?: string,
    workspaceId?: string,
  ): Promise<Plugin> {
    const p = await readPackage(source);
    installable(p);
    source = p.path;
    const existing = this.records.list().find((item) => item.id === p.id);
    if (
      existing &&
      (!workspaceId ||
        existing.workspaceId !== workspaceId ||
        existing.source !== "installed")
    )
      throw new ServiceError(409, "CONFLICT", "插件已安装");
    const namespace = applicationDirectory(this.path, p.id),
      dest = join(namespace, "package");
    await assertApplicationPath(this.path, dest);
    if (
      relative(source, namespace) === "" ||
      !relative(source, namespace).startsWith("..")
    )
      invalid("插件源目录不能包含安装目录");
    if (!existing && (await exists(dest)))
      throw new ServiceError(409, "CONFLICT", "插件已安装");
    await fs.mkdir(namespace, { recursive: true });
    const stage = await fs.mkdtemp(join(namespace, ".install-"));
    try {
      await copyPackage(source, stage);
      const staged = await readPackage(stage);
      if (p.id !== staged.id || p.moduleId !== staged.moduleId)
        invalid("插件身份在安装过程中发生变化");
      installable(staged);
      inspection(staged);
      const digest = packageDigest(stage);
      if (review && review !== digest) invalid("安装包已变更，请重新确认");
      if (!review) invalid("请先审核插件声明及来源");
      const backup = stage + ".previous";
      if (existing) await fs.rename(dest, backup);
      let moved = false;
      try {
        await fs.rename(stage, dest);
        moved = true;
        await this.records.add(dest, { enabled }, { review, workspaceId });
      } catch (error) {
        if (moved) await fs.rm(dest, { recursive: true, force: true });
        if (existing) await fs.rename(backup, dest);
        throw error;
      }
      if (existing) await fs.rm(backup, { recursive: true, force: true });
      return this.get(p.id);
    } finally {
      await fs.rm(stage, { recursive: true, force: true });
    }
  }
  async remove(id: unknown) {
    const p = await this.get(id);
    if (p.source !== "installed") invalid("内置插件不能移除");
    const expected = join(applicationDirectory(this.path, p.id), "package");
    await assertApplicationPath(this.path, expected);
    if (!(await exists(expected))) {
      // Unregister a missing package without touching its data directory.
      await this.records.remove(p.id);
      return { id: p.id, path: expected };
    }
    if (p.path !== (await fs.realpath(expected))) invalid("插件安装路径异常");
    const tomb = expected + ".remove";
    if (await exists(tomb))
      throw new ServiceError(409, "CONFLICT", "上次应用移除尚未清理");
    await fs.rename(expected, tomb);
    try {
      await this.records.remove(p.id);
    } catch (e) {
      await fs.rename(tomb, expected);
      throw e;
    }
    await fs.rm(tomb, { recursive: true });
    return { id: p.id, path: expected };
  }
}
