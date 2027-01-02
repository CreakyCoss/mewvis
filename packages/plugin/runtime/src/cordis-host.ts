import {
  createApplicationFileClient,
  type ApplicationFileClient,
} from "@mewvis/plugin-sdk/files";
import { APP_DISPLAY_NAME } from "@mewvis/product-config";
import {
  createApplicationChatClient,
  type ApplicationChatClient,
} from "@mewvis/plugin-sdk/chat";
import {
  createApplicationDataClient,
  type ApplicationDataClient,
} from "@mewvis/plugin-sdk/data";
import { Context, Inject, type Fiber, type Plugin } from "@deepseek-ai/cordis";
import { Contributions } from "./contributions.js";
import type {
  ApplicationToolSchema,
  ApplicationSkillViewOptions,
} from "./contracts.js";
import {
  createApplicationMediaClient,
  type ApplicationMediaClient,
} from "@mewvis/plugin-sdk/media";
import { isAbsolute, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { createPluginSettings } from "./settings-provider.js";

export type CordisToolSchema = ApplicationToolSchema;

export type CordisApplicationId = string;

export type CordisToolCall = Readonly<{
  callId: string;
  name: string;
  arguments: unknown;
  signal?: AbortSignal;
}>;

export type CordisApplicationHostOptions = Readonly<{
  chat?: (applicationId: string) => ApplicationChatClient | undefined;
  data?: (applicationId: string) => ApplicationDataClient;
  files?: (applicationId: string) => ApplicationFileClient;
  media?: (applicationId: string) => ApplicationMediaClient;
  /** Desktop-owned settings, isolated by full application identity. */
  applicationSettingsRoot?: string;
}>;

type LoadedApplication = Readonly<{
  application: Plugin;
  fiber: Fiber;
  releaseServices?: () => void;
  readProvider?: () => unknown;
}>;

const APPLICATION_START_TIMEOUT_MS = 15_000;

const requiredApplicationId = (id: string) => {
  const value = id.trim();
  if (!value) throw new Error("应用 ID 不能为空。");
  return value;
};

const awaitApplicationStart = async (
  task: PromiseLike<unknown>,
  label: string,
) => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () =>
            reject(
              new Error(
                `应用启动超时：${label}。它可能依赖 ${APP_DISPLAY_NAME} 尚未提供的宿主服务。`,
              ),
            ),
          APPLICATION_START_TIMEOUT_MS,
        );
        timer.unref?.();
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
};

export const resolveCordisApplicationModule = (module: object): Plugin => {
  const namespace = module as Readonly<{ default?: unknown }>;
  for (const candidate of [namespace.default, namespace]) {
    if (
      typeof candidate === "function" ||
      (typeof candidate === "object" &&
        candidate !== null &&
        typeof (candidate as { apply?: unknown }).apply === "function")
    ) {
      return candidate as Plugin;
    }
  }
  throw new Error(
    "模块没有导出 Cordis 应用入口；需要 default application 或具名 apply(ctx, config)。",
  );
};

export class CordisApplicationHost {
  readonly context: Context;

  private readonly loaded = new Map<CordisApplicationId, LoadedApplication>();
  private disposed = false;

  private constructor(
    context: Context,
    private readonly contributions: Contributions,
    private readonly chatFactory?: CordisApplicationHostOptions["chat"],
    private readonly dataFactory?: CordisApplicationHostOptions["data"],
    private readonly fileFactory?: CordisApplicationHostOptions["files"],
    private readonly mediaFactory?: CordisApplicationHostOptions["media"],
    private readonly applicationSettingsRoot?: string,
  ) {
    this.context = context;
  }

  static async create(options: CordisApplicationHostOptions = {}) {
    const context = new Context();
    try {
      return new CordisApplicationHost(
        context,
        new Contributions(),
        options.chat,
        options.data,
        options.files,
        options.media,
        options.applicationSettingsRoot,
      );
    } catch (error) {
      await context.fiber.dispose();
      throw error;
    }
  }

  get applicationIds(): readonly CordisApplicationId[] {
    return Object.freeze([...this.loaded.keys()]);
  }

  async load(id: CordisApplicationId, application: Plugin, config?: unknown) {
    this.assertActive();
    const applicationId = requiredApplicationId(id);
    if (this.loaded.has(applicationId))
      throw new Error(`应用已经加载：${applicationId}`);

    const chat =
      this.chatFactory?.(applicationId) ??
      createApplicationChatClient({
        request: async () => {
          throw new Error(
            "当前应用运行环境未提供桌面聊天连接或应用未声明 chat 权限",
          );
        },
        subscribe: () => () => {},
      });
    const settings = await createPluginSettings(
      applicationId,
      this.applicationSettingsRoot,
    );
    const scope = this.context
      .isolate("settings")
      .isolate("tools")
      .isolate("skills")
      .isolate("chat")
      .isolate("storage")
      .isolate("workspaces")
      .isolate("files")
      .isolate("pluginRead")
      .isolate("media");
    const data =
      this.dataFactory?.(applicationId) ??
      createApplicationDataClient({
        version: 1,
        request: async () => ({
          ok: false,
          error: {
            code: "CAPABILITY_UNAVAILABLE",
            message: "当前应用运行环境未提供持久化数据连接",
          },
        }),
      });
    const files =
      this.fileFactory?.(applicationId) ??
      createApplicationFileClient({
        version: 1,
        request: async () => ({
          ok: false,
          error: {
            code: "CAPABILITY_UNAVAILABLE",
            message: "当前运行环境未提供文件服务",
          },
        }),
      });
    const removeSettings = scope.provide("settings", settings);
    const removeFiles = scope.provide("files", files);
    const media =
      this.mediaFactory?.(applicationId) ??
      createApplicationMediaClient({
        version: 1,
        request: async () => ({
          ok: false,
          error: {
            code: "CAPABILITY_UNAVAILABLE",
            message: "当前运行环境未提供媒体处理服务",
          },
        }),
      });
    const removeMedia = scope.provide("media", media);
    const removeStorage = scope.provide("storage", data.storage);
    const removeWorkspaces = scope.provide("workspaces", data.workspaces);
    const removeChat = chat ? scope.provide("chat", chat) : undefined;
    const registry = this.contributions.scope(applicationId);
    const removeTools = scope.provide("tools", registry.tools);
    const removeSkills = scope.provide("skills", registry.skills);
    const releaseServices = () => {
      registry.dispose();
      void removeSettings();
      void removeTools();
      void removeSkills();
      chat?.dispose();
      void removeChat?.();
      void removeFiles();
      void removeMedia();
      void removeStorage();
      void removeWorkspaces();
    };
    const fiber = scope.registry.plugin(application, config);
    try {
      await awaitApplicationStart(fiber, applicationId);
      this.assertRequiredServices(applicationId, application, scope);
      this.loaded.set(
        applicationId,
        Object.freeze({
          application,
          fiber,
          releaseServices,
          readProvider: () => scope.get("pluginRead"),
        }),
      );
    } catch (error) {
      await fiber.dispose();
      releaseServices();
      throw error;
    }
  }

  async loadModule(id: CordisApplicationId, module: object, config?: unknown) {
    await this.load(id, resolveCordisApplicationModule(module), config);
  }

  /** Load an installed package name or absolute file URL through Node ESM. */
  async loadSpecifier(
    id: CordisApplicationId,
    specifier: string | URL,
    config?: unknown,
  ) {
    this.assertActive();
    const importSpecifier =
      specifier instanceof URL
        ? specifier.href
        : isAbsolute(specifier)
          ? pathToFileURL(specifier).href
          : specifier;
    const module = (await import(importSpecifier)) as object;
    await this.loadModule(id, module, config);
  }

  readProvider(id: CordisApplicationId): unknown {
    return this.loaded.get(id)?.readProvider?.();
  }

  async unload(id: CordisApplicationId) {
    const applicationId = requiredApplicationId(id);
    const loaded = this.loaded.get(applicationId);
    if (loaded) {
      this.loaded.delete(applicationId);
      await loaded.fiber.dispose();
      loaded.releaseServices?.();
      return true;
    }
    return false;
  }

  toolSchemas(): CordisToolSchema[] {
    this.assertActive();
    return this.contributions.schemas();
  }

  executeTool(call: CordisToolCall) {
    this.assertActive();
    return this.contributions.execute(call);
  }

  async listSkills(_options?: ApplicationSkillViewOptions) {
    this.assertActive();
    return this.contributions.list();
  }

  async getSkill(name: string, _options?: ApplicationSkillViewOptions) {
    this.assertActive();
    return this.contributions.skill(name);
  }

  async dispose() {
    if (this.disposed) return;
    this.disposed = true;
    const loaded = [...this.loaded.values()];
    this.loaded.clear();
    await this.context.fiber.dispose();
    loaded.forEach((entry) => entry.releaseServices?.());
  }

  private assertActive() {
    if (this.disposed) throw new Error("Cordis 应用宿主已经关闭。");
  }

  private assertRequiredServices(
    id: string,
    application: Plugin,
    scope = this.context,
  ) {
    const required = Inject.resolve((application as { inject?: never }).inject);
    const missing = Object.keys(required).filter(
      (name) => scope.get(name as never) === undefined,
    );
    if (missing.length > 0) {
      throw new Error(
        `应用 ${id} 依赖 ${APP_DISPLAY_NAME} 尚未提供的服务：${missing.join("、")}`,
      );
    }
  }
}
