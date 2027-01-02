import { pathToFileURL } from "node:url";
import type {
  WorkspaceActions,
  WorkspaceContext,
} from "@mewvis/plugin-sdk/workspace";
import {
  relativePath,
  root,
  safePath,
} from "../../infrastructure/filesystem/paths.js";
import { atomicText } from "../../infrastructure/filesystem/json.js";
import { command } from "../../infrastructure/process/command.js";
import { Serial } from "../../shared/serial.js";
import {
  type JsonObject,
  nonempty,
  object,
  onlyKeys,
  ServiceError,
} from "../../shared/validation.js";
import type { PluginRegistry } from "./registry.js";

/** Private UI actions are available only on trusted, bundled code. No entry path comes from the client. */
export class WorkspacePluginActions {
  private readonly sessions = new Map<
    string,
    { queue: Serial; controller: AbortController }
  >();
  private closed = false;

  constructor(
    private readonly registry: PluginRegistry,
    private readonly dataDirectoryName: string,
  ) {}

  async revoke(id: string) {
    const session = this.sessions.get(id);
    if (!session) return;
    this.sessions.delete(id);
    session.controller.abort(
      new ServiceError(499, "COMMAND_ABORTED", "操作已取消"),
    );
    await session.queue.run(async () => {});
  }

  async close() {
    this.closed = true;
    await Promise.all([...this.sessions.keys()].map((id) => this.revoke(id)));
  }

  async invoke(input: JsonObject) {
    onlyKeys(input, ["pluginId", "workspacePath", "action", "args"]);
    const id = nonempty(input.pluginId, "pluginId");
    const action = nonempty(input.action, "action");
    const args = object(input.args ?? {}, "args");
    // Allocate queues only for registered packages. Reauthorize queued work before executing it.
    if (
      this.closed ||
      !this.registry
        .registrations()
        .some((p) => p.id === id && p.source === "bundled")
    )
      throw new ServiceError(
        403,
        "PERMISSION_DENIED",
        "仅允许内置插件使用工作区操作",
      );
    const session = this.sessions.get(id) ?? {
      queue: new Serial(),
      controller: new AbortController(),
    };
    this.sessions.set(id, session);
    const { signal } = session.controller;
    return session.queue.run(async () => {
      signal.throwIfAborted();
      const plugin = await this.registry.authorize(id, "workspace-files");
      if (
        plugin.source !== "bundled" ||
        plugin.trust !== "system" ||
        !plugin.workspaceEntry
      )
        throw new ServiceError(
          403,
          "PERMISSION_DENIED",
          "插件未提供原生工作区操作",
        );
      const workspacePath = await root(input.workspacePath);
      signal.throwIfAborted();
      const { default: handlers } = (await import(
        pathToFileURL(plugin.workspaceEntry).href
      )) as { default: WorkspaceActions };
      if (
        !Object.hasOwn(handlers, action) ||
        typeof handlers[action] !== "function"
      )
        throw new ServiceError(404, "NOT_FOUND", "工作区操作不存在");

      const context: WorkspaceContext = {
        workspacePath,
        dataDirectoryName: this.dataDirectoryName,
        signal,
        relativePath,
        resolve: (path) => safePath(workspacePath, path),
        writeText: async (path, value) => {
          const dest = await safePath(workspacePath, path);
          signal.throwIfAborted();
          await atomicText(dest, value);
        },
        command: (file, argv, options) => {
          if (!plugin.permissions.includes("process"))
            throw new ServiceError(
              403,
              "PERMISSION_DENIED",
              "插件未声明 process",
            );
          return command(file, argv, {
            ...options,
            cwd: workspacePath,
            signal,
          });
        },
        error: (status, code, message) =>
          new ServiceError(status, code, message),
      };
      signal.throwIfAborted();
      return handlers[action](context, args);
    });
  }
}
