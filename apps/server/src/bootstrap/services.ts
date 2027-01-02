import { hostProtectedPaths } from "../modules/files/util.js";
import {
  applicationDirectory,
  PluginRegistry,
} from "../modules/plugins/registry.js";
import { lstat, realpath } from "node:fs/promises";
import { SystemDialogs } from "../modules/system-dialogs/service.js";
import type { NativePicker } from "../infrastructure/dialogs/native-picker.js";
import { join } from "node:path";
import type { RuntimeConfig } from "../config/runtime.js";
import { leaseDataDirectory } from "../storage/lease.js";
import { ConfigDatabase } from "../storage/config/database.js";
import { AgentRuntimeSupervisor } from "../modules/agent/runtime/supervisor.js";
import { AgentRuntimeHost } from "../modules/agent/host.js";
import { Sandbox } from "../modules/agent/sandbox.js";
import { Applications } from "../modules/applications/service.js";
import { WorkspaceFiles } from "../modules/files/service.js";
import { Chats } from "../modules/chats/service.js";
import { Skills } from "../modules/skills/service.js";
import { WorkspacePluginActions } from "../modules/plugins/workspace.js";
import { Databases } from "../modules/database-admin/service.js";
import { ManagedKnowledge } from "../modules/knowledge/managed.js";
import { WorkspaceService } from "../modules/workspaces/service.js";
import { WorkspaceRepository } from "../modules/workspaces/repository.js";
import { LlmSettingsService } from "../modules/settings/llm-service.js";
import { LlmRepository } from "../modules/settings/llm-repository.js";
import { AgentSettingsService } from "../modules/settings/agents-service.js";
import { AgentSettingsRepository } from "../modules/settings/agents-repository.js";
import { AppearanceSettingsService } from "../modules/settings/appearance.js";
import {
  createDesktopExtensionAdapter,
  resumeExtensionTask,
} from "./extensions.js";
import { Plugins } from "../modules/plugins/service.js";

/** Own resources even while initialization is incomplete, so failures follow the same cleanup path. */
export class ServerServices {
  readonly supervisor: AgentRuntimeSupervisor;
  private readonly dialogs: SystemDialogs;
  private readonly files: WorkspaceFiles;
  private readonly applications: Applications;
  private readonly workspaceActions: WorkspacePluginActions;
  private database?: ConfigDatabase;
  private managedKnowledge?: ManagedKnowledge;
  private releaseLease?: () => void;

  constructor(
    private readonly config: RuntimeConfig,
    nativePicker?: NativePicker,
  ) {
    this.dialogs = new SystemDialogs(nativePicker);
    this.supervisor = new AgentRuntimeSupervisor(config);
    this.files = new WorkspaceFiles(this.supervisor.events);
    const registry = new PluginRegistry(
      join(config.dataDir, "apps"),
      config.bundledPluginsPath,
    );
    this.workspaceActions = new WorkspacePluginActions(registry, config.appDataDirName);
    this.applications = new Applications(
      config,
      this.supervisor,
      registry,
      async () => {
        const paths =
          this.database?.connection
            .prepare("SELECT path FROM workspaces")
            .all()
            .map((row) => String(row.path)) ?? [];
        const workspacePaths = [];
        for (const path of paths) {
          try {
            if (
              (await lstat(path)).isDirectory() &&
              (await realpath(path)) === path
            )
              workspacePaths.push(path);
          } catch {}
        }
        const applications =
          await this.applications.packages.activeApplications();
        const applicationDataPaths = applications.map((app) =>
          applicationDirectory(this.applications.packages.path, app.id),
        );
        const protectedPaths = hostProtectedPaths(
          config.dataDir,
          applicationDataPaths,
          workspacePaths,
        );
        return { dataPath: config.dataDir, workspacePaths, protectedPaths };
      },
    );
  }

  async initialize() {
    const config = this.config;
    this.releaseLease = leaseDataDirectory(config.dataDir);
    this.database = new ConfigDatabase(config.dataDir, true);
    const database = this.database;
    this.managedKnowledge = new ManagedKnowledge(
      database,
      config.dataDir,
      () => {
        this.supervisor.events.publish("knowledge_service_changed", {});
      },
    );
    const agent = new AgentRuntimeHost(
      this.supervisor,
      (id, cwd) => this.applications.session(id, cwd),
      (taskId) => resumeExtensionTask(this.supervisor, taskId),
      async (workspacePath) =>
        hostProtectedPaths(
          config.dataDir,
          (await this.applications.packages.activeApplications()).map((app) =>
            applicationDirectory(this.applications.packages.path, app.id),
          ),
          [workspacePath],
        ),
      this.applications.chatReferences,
    );
    const llm = new LlmSettingsService(new LlmRepository(database));
    const chats = new Chats(config.appDataDirName, this.files, (path, id) =>
      this.applications.chatReferences.revoke(agent.chatScope(path, id)),
    );
    return {
      agent,
      settings: {
        llm,
        agents: new AgentSettingsService(new AgentSettingsRepository(database)),
        appearance: new AppearanceSettingsService(database, (snapshot) =>
          this.supervisor.events.publish(
            "appearance_settings_changed",
            snapshot,
          ),
        ),
      },
      workspaces: new WorkspaceService(
        new WorkspaceRepository(database),
        join(config.dataDir, config.defaultWorkspaceDirName),
      ),
      dialogs: this.dialogs,
      plugins: new Plugins(
        this.applications.packages,
        {
          host: createDesktopExtensionAdapter({
            config,
            agent,
            supervisor: this.supervisor,
            chats,
            llm,
          }),
          changed: () => this.supervisor.events.publish("plugins_changed", {}),
        },
        (id, enabled) => this.applications.pluginChanged(id, enabled),
        this.workspaceActions,
      ),
      files: this.files,
      chats,
      skills: new Skills(database, config.dataDir, config.bundledSkillsPath),
      sandbox: new Sandbox(config),
      databases: new Databases(database),
      managedKnowledge: this.managedKnowledge,
      applications: this.applications,
    };
  }

  async shutdown() {
    this.files.close();
    const results = await Promise.allSettled([
      this.workspaceActions.close(),
      this.dialogs.close(),
      this.managedKnowledge?.close(),
      this.applications.close(),
      this.supervisor.close(),
    ]);
    const failed = results.find((r) => r.status === "rejected");
    if (failed?.status === "rejected") throw failed.reason;
  }

  dispose() {
    this.database?.close();
    this.releaseLease?.();
  }
}
export type Services = Awaited<ReturnType<ServerServices["initialize"]>>;
