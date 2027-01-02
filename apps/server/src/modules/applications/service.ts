import {
  applicationProtectedPaths,
  hostProtectedPaths,
} from "../files/util.js";
import {
  ApplicationFiles,
  type FileScope,
} from "../files/application-files.js";
import { join } from "node:path";
import {
  PluginRegistry,
  applicationDirectory,
  assertApplicationPath,
} from "../plugins/registry.js";
import { projectPackage } from "./publish-project.js";
import { activateProject } from "./project-runtime.js";
import { ApplicationData } from "./data.js";
import { PluginRuntime } from "../plugins/runtime.js";
import { systemProvider } from "../plugins/system.js";
import { ChatReferences } from "../plugin-services/chat-references.js";
import { DeclaredServices } from "../plugin-services/declared-services.js";
import { PluginServices } from "../plugin-services/service.js";
import { readApplicationImage } from "./images.js";
import { ApplicationMedia } from "../media/service.js";

import {
  invalid,
  object,
  nonempty,
  ServiceError,
  type JsonObject,
} from "../../shared/validation.js";

import type { AgentRuntimeSupervisor } from "../agent/runtime/supervisor.js";
import type { RuntimeConfig } from "../../config/runtime.js";
export const applicationsBare = [
  "list_application_capabilities",
  "list_plugin_references",
  "connect_application_data",
  "request_application_data",
  "disconnect_application_data",
  "connect_application_files",
  "request_application_files",
  "request_application_media",
  "disconnect_application_files",
  "connect_host_files",
];
export class Applications {
  readonly data: ApplicationData;
  readonly host: PluginRuntime;
  readonly declaredServices: DeclaredServices;
  readonly chatReferences: ChatReferences;
  readonly pluginServices: PluginServices;
  readonly files: ApplicationFiles;
  readonly media: ApplicationMedia;
  constructor(
    private config: RuntimeConfig,
    private supervisor: AgentRuntimeSupervisor,
    readonly packages: PluginRegistry,
    hostScope?: () => Promise<FileScope>,
  ) {
    this.data = new ApplicationData(this.packages, supervisor.events);
    this.files = new ApplicationFiles(async (id) => {
      if (id === null)
        return hostScope
          ? hostScope()
          : {
              dataPath: config.dataDir,
              workspacePaths: [],
              protectedPaths: hostProtectedPaths(config.dataDir, [], []),
            };
      const app = await this.packages.authorize(id, "workspace-files");
      const dataPath = applicationDirectory(this.packages.path, app.id);
      await assertApplicationPath(this.packages.path, dataPath);
      const workspacePaths = app.permissions.includes("application-workspaces")
        ? await this.data.fileWorkspaces(app.id)
        : [];
      const protectedPaths = applicationProtectedPaths(
        dataPath,
        workspacePaths,
      );
      return {
        dataPath,
        workspacePaths,
        protectedPaths: [...protectedPaths, join(config.dataDir, "media")],
      };
    }, supervisor.events);
    this.media = new ApplicationMedia(
      this.files,
      join(config.dataDir, "media"),
      config.env,
    );
    this.host = new PluginRuntime(
      config,
      this.packages,
      this.data,
      supervisor.events,
      this.files,
      this.media,
    );
    this.pluginServices = new PluginServices(this.packages, this.host);
    this.declaredServices = new DeclaredServices(
      this.packages,
      this.pluginServices,
    );
    this.chatReferences = new ChatReferences(
      this.declaredServices,
      this.packages.serial,
    );
    supervisor.setApplicationToolHandler(async (call, workspacePath) => {
      const plugin = await this.packages.authorize(call.applicationId, "chat");
      if (
        plugin.source === "bundled" &&
        systemProvider(plugin.id)?.workspaceRequired(
          nonempty(call.toolName, "toolName"),
        )
      )
        await this.data.requireWorkspace(
          plugin.id,
          object(call.arguments).workspaceId,
          workspacePath,
        );
      return this.host.invoke("execute", call);
    });
  }
  async close() {
    this.chatReferences.close();
    this.pluginServices.close();
    await this.media.close();
    await this.files.close();
    this.data.close();
    await this.host.close();
  }
  async session(id: unknown, cwd?: string) {
    const p = await this.packages.authorize(id, "chat");
    return {
      access: p.agentAccess ?? {},
      resources: {
        items: [
          await this.host.invoke("runtimeResources", {
            applicationId: p.id,
            cwd,
          }),
        ],
      },
    };
  }
  private async revokeAccess(id: string) {
    await this.media.revoke(id);
    await this.files.revoke(id);
    this.data.revoke(id);
    this.supervisor.abortApplication(id);
    this.supervisor.events.publish("application-chat:revoke", {
      applicationId: id,
    });
  }
  private invalidateServices(id: string) {
    this.chatReferences.invalidate(id);
    this.pluginServices.invalidate(id);
  }
  private async revoke(id: string) {
    this.invalidateServices(id);
    for (const runtime of this.packages.instances.release(id))
      await this.revokeAccess(runtime);
    await this.revokeAccess(id);
    await this.host.stop(id);
  }
  async pluginChanged(id: string, enabled: boolean) {
    if (!enabled) return this.revoke(id);
    this.invalidateServices(id);
    await this.host.stop(id);
  }
  commands() {
    return {
      list_plugin_references: () => this.chatReferences.list(),
      search_plugin_references: (input: JsonObject) =>
        this.chatReferences.search(input),
      list_application_capabilities: () => this.declaredServices.list(),
      inspect_project_plugin: (input: JsonObject) =>
        this.packages.serial.run(() =>
          projectPackage(input, this.packages, this.host),
        ),
      publish_project_plugin: (input: JsonObject) =>
        this.packages.serial.run(async () => {
          const plugin = await projectPackage(
            input,
            this.packages,
            this.host,
            (id) => this.revoke(id),
          );
          this.supervisor.events.publish("plugins_changed", {});
          return plugin;
        }),
      activate_application_project: (i: JsonObject) =>
        this.packages.serial.run(() =>
          activateProject(i, this.packages, this.host, (id) =>
            this.revokeAccess(id),
          ),
        ),

      get_application_runtime: async (i: JsonObject) => {
        const id = nonempty(i.applicationId, "applicationId");
        await this.packages.authorize(id);
        const catalog = await this.host.invoke("catalog", {
          applicationId: id,
        });
        const runtime = catalog.applications.find(
          (item: { id: string }) => item.id === id,
        );
        if (!runtime)
          throw new ServiceError(404, "NOT_FOUND", "应用运行信息不存在");
        return runtime;
      },
      get_application_icon: async (i: JsonObject) => {
        const application = await this.packages.get(i.applicationId);
        return readApplicationImage(application.path, application.icon, "icon");
      },
      get_application_cover: async (i: JsonObject) => {
        const application = await this.packages.get(i.applicationId);
        return readApplicationImage(
          application.path,
          application.cover,
          "cover",
        );
      },
      execute_application_ui_tool: (i: JsonObject) =>
        this.host.invoke("execute", i),
      get_application_ui_document: async (i: JsonObject) => {
        const applicationId = nonempty(i.applicationId, "applicationId");
        const document = await this.host.invoke("uiDocument", {
          applicationId,
        });
        if (i.connectServices !== true) return document;
        return this.packages.serial.run(async () => {
          await this.declaredServices.preparePage(applicationId);
          return this.pluginServices.frames.attach(applicationId, document);
        });
      },
      connect_application_data: (i: JsonObject) =>
        this.data.connect(i.applicationId),
      request_application_data: (i: JsonObject) =>
        this.data.request(i.connection, i.request),
      disconnect_application_data: (i: JsonObject) => {
        this.data.disconnect(i.connection);
        return null;
      },
      connect_application_files: (i: JsonObject) =>
        this.files.connect(nonempty(i.applicationId, "applicationId")),
      connect_host_files: () => this.files.connect(null),
      request_application_files: async (i: JsonObject) => {
        try {
          return {
            ok: true,
            value: await this.files.request(i.connection, i.request),
          };
        } catch (error) {
          return {
            ok: false,
            error: {
              code: error instanceof ServiceError ? error.code : "FILE_ERROR",
              message:
                error instanceof ServiceError ? error.message : "文件操作失败",
            },
          };
        }
      },
      request_application_media: async (i: JsonObject) => {
        try {
          return {
            ok: true,
            value: await this.media.request(i.connection, i.request),
          };
        } catch (error) {
          return {
            ok: false,
            error: {
              code: error instanceof ServiceError ? error.code : "MEDIA_ERROR",
              message: error instanceof Error ? error.message : "媒体操作失败",
            },
          };
        }
      },
      disconnect_application_files: async (i: JsonObject) => {
        await this.files.disconnect(i.connection);
        return null;
      },
      get_file_preview: (i: JsonObject) =>
        this.files.describePreview(nonempty(i.id, "id")),
      close_file_preview: async (i: JsonObject) => {
        await this.files.closePreview(nonempty(i.id, "id"));
        return null;
      },
      post_application_chat: (i: JsonObject) => this.host.post(i),
      answer_application_workspace_interaction: (i: JsonObject) =>
        this.data.answer(i),
    };
  }
}
