import type { ApplicationFiles } from "../files/application-files.js";
import type {
  Json,
  ReadBinding,
  ReadInvocation,
} from "@mewvis/plugin-contracts";
import type { ApplicationMedia } from "../media/service.js";
import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { ProcessLifecycle } from "../../infrastructure/process/lifecycle.js";

import {
  runtimeEnvironment,
  type RuntimeConfig,
} from "../../config/runtime.js";
import type { EventHub } from "../../infrastructure/events/event-hub.js";
import {
  ServiceError,
  object,
  nonempty,
  type JsonObject,
} from "../../shared/validation.js";
import { PluginRegistry } from "./registry.js";
import { ApplicationData } from "../applications/data.js";
import type { MewvisToolScope } from "@mewvis/plugin-sdk";
export class PluginProcess {
  private child?: ChildProcessWithoutNullStreams;
  private lifecycle?: ProcessLifecycle;
  private generation = 0;
  private quarantined = false;
  private connection = "";
  private workerLifetime?: AbortController;
  private readonly toolScopes = new Map<string, Map<string, MewvisToolScope>>();
  private starting?: Promise<void>;
  private pending = new Map<
    string,
    {
      resolve: (v: any) => void;
      reject: (e: Error) => void;
      timer: NodeJS.Timeout;
      maxResponseBytes: number;
    }
  >();
  private dataConnections: string[] = [];
  private fileConnections: string[] = [];
  private closing = false;
  constructor(
    private config: RuntimeConfig,
    private packages: PluginRegistry,
    private data: ApplicationData,
    private events: EventHub,
    private files?: ApplicationFiles,
    private media?: ApplicationMedia,
    private packageId?: string,
  ) {}
  private send(message: unknown) {
    if (!this.child || this.child.stdin.destroyed)
      throw new ServiceError(
        503,
        "APPLICATION_HOST_UNAVAILABLE",
        "应用宿主未连接",
      );
    const line = JSON.stringify(message) + "\n";
    if (Buffer.byteLength(line) > 4 * 1024 * 1024)
      throw new ServiceError(413, "MESSAGE_TOO_LARGE", "应用宿主消息过大");
    if (this.child.stdin.writableLength > 8 * 1024 * 1024)
      throw new ServiceError(
        503,
        "APPLICATION_HOST_BUSY",
        "应用宿主输入队列已满",
      );
    this.child.stdin.write(line);
  }
  private rpc(
    method: string,
    params: unknown = {},
    signal?: AbortSignal,
  ): Promise<any> {
    const id = randomUUID();
    const cancel = () => {
      const pending = this.pending.get(id);
      if (!pending) return;
      this.pending.delete(id);
      clearTimeout(pending.timer);
      pending.reject(new ServiceError(409, "READ_CANCELLED", "服务读取已取消"));
      try {
        this.send({ type: "plugin-read:cancel", id });
      } catch {
        // A disconnected host cannot deliver a late result. Its own deadline still applies.
      }
    };
    const response = new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (signal) return cancel();
        this.pending.delete(id);
        reject(
          new ServiceError(504, "APPLICATION_HOST_TIMEOUT", "应用宿主响应超时"),
        );
        if (method !== "plugin.read.bind") void this.stop().catch(() => {});
      }, 65000);
      timer.unref();
      this.pending.set(id, {
        resolve,
        reject,
        timer,
        maxResponseBytes: (method === "uiDocument" ? 24 : 4) * 1024 * 1024,
      });
      try {
        signal?.throwIfAborted();
        signal?.addEventListener("abort", cancel, { once: true });
        this.send({ id, method, params });
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(e);
      }
    });
    return signal
      ? response.finally(() => signal.removeEventListener("abort", cancel))
      : response;
  }
  private receive(message: any, connection: string) {
    if (connection !== this.connection) return;
    if (message.type === "application-files:request" && this.files) {
      const service = message.service === "media" ? this.media : this.files;
      void (
        service
          ? service.request(message.connection, message.request)
          : Promise.reject(
              new ServiceError(503, "CAPABILITY_UNAVAILABLE", "媒体服务不可用"),
            )
      )
        .then(
          (value) => ({ ok: true, value }),
          (error) => ({
            ok: false,
            error: {
              code:
                error instanceof ServiceError
                  ? error.code
                  : message.service === "media"
                    ? "MEDIA_ERROR"
                    : "FILE_ERROR",
              message:
                error instanceof ServiceError
                  ? error.message
                  : message.service === "media"
                    ? "媒体操作失败"
                    : "文件操作失败",
            },
          }),
        )
        .then((response) => {
          if (connection === this.connection)
            try {
              this.send({
                type: "application-files:response",
                id: message.id,
                response,
              });
            } catch {}
        });
      return;
    }
    if (message.type === "application-data:request") {
      void this.data
        .request(message.connection, message.request)
        .then((response) => {
          if (connection === this.connection)
            try {
              this.send({
                type: "application-data:response",
                id: message.id,
                response,
              });
            } catch {}
        });
      return;
    }
    if (message.type === "application-chat:request") {
      this.events.publish("application-chat:request", {
        ...message,
        connectionId: connection,
      });
      return;
    }
    const p = this.pending.get(String(message.id));
    if (p) {
      clearTimeout(p.timer);
      this.pending.delete(String(message.id));
      if (message.error)
        p.reject(
          new ServiceError(
            400,
            "APPLICATION_HOST_ERROR",
            String(message.error.message ?? "应用宿主操作失败"),
          ),
        );
      else p.resolve(message.result);
    }
  }
  private fail(error: Error) {
    this.workerLifetime?.abort();
    this.workerLifetime = undefined;
    this.toolScopes.clear();
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(error);
    }
    this.pending.clear();
    for (const token of this.dataConnections) this.data.disconnect(token);
    this.dataConnections = [];
    for (const token of this.fileConnections)
      void this.files?.disconnect(token);
    this.fileConnections = [];
  }
  private async ensure() {
    if (this.closing || this.quarantined)
      throw new ServiceError(503, "SERVER_CLOSING", "服务正在关闭");
    if (this.starting) return this.starting;
    if (this.child) return;
    const generation = this.generation;
    this.starting = (async () => {
      const applications = (await this.packages.list()).filter(
        (p) =>
          !p.error &&
          (this.packageId
            ? p.id === this.packageId && p.source === "installed"
            : p.source !== "installed"),
      );
      if (this.closing || generation !== this.generation)
        throw new ServiceError(
          503,
          "APPLICATION_HOST_CHANGED",
          "应用宿主配置已更改",
        );
      const child = spawn(
        this.config.nodeBinary,
        [join(dirname(this.config.cliPath), "app-host/service.mjs")],
        {
          cwd: dirname(this.config.cliPath),
          env: runtimeEnvironment(this.config),
          stdio: ["pipe", "pipe", "pipe"],
          windowsHide: true,
        },
      );
      this.child = child;
      this.lifecycle = new ProcessLifecycle(child, this.config);
      const connection = randomUUID();
      this.connection = connection;
      let buffer = Buffer.alloc(0);
      child.stdout.on("data", (chunk: Buffer) => {
        buffer = Buffer.concat([buffer, chunk]);
        let offset: number;
        while ((offset = buffer.indexOf(10)) >= 0) {
          if (offset > 24 * 1024 * 1024) {
            child.kill("SIGKILL");
            return;
          }
          const line = buffer.subarray(0, offset).toString("utf8");
          buffer = buffer.subarray(offset + 1);
          try {
            const message = JSON.parse(line);
            const maxBytes =
              this.pending.get(String(message.id))?.maxResponseBytes ??
              4 * 1024 * 1024;
            if (offset > maxBytes) throw new Error("应用宿主响应过大");
            this.receive(message, connection);
          } catch {
            child.kill("SIGKILL");
            return;
          }
        }
        // The frame bound allows UI documents; completed frames are checked against their own RPC method.
        if (buffer.length > 24 * 1024 * 1024) child.kill("SIGKILL");
      });
      child.stderr.on("data", () => {});
      child.stdin.on("error", () => {});
      child.on("error", () => {
        if (this.child !== child) return;
        this.fail(
          new ServiceError(
            503,
            "APPLICATION_HOST_UNAVAILABLE",
            "无法启动应用宿主，请构建 app-host",
          ),
        );
      });
      child.on("close", () => {
        if (this.child === child) {
          this.child = undefined;
          this.quarantined = false;
          this.fail(
            new ServiceError(
              503,
              "APPLICATION_HOST_DISCONNECTED",
              "应用宿主已断开",
            ),
          );
          this.events.publish("application-chat:disconnect", {
            connectionId: connection,
          });
        }
      });
      try {
        const configured = [];
        for (const p of applications.filter(
          (p) => p.enabled && (p.entry || p.hasPage),
        )) {
          let dataConnection: null | string = null;
          if (
            p.entry &&
            p.permissions.some((v: string) =>
              ["application-data", "application-workspaces"].includes(v),
            )
          ) {
            dataConnection = await this.data.connect(p.id);
            this.dataConnections.push(dataConnection);
          }
          let fileConnection: string | null = null;
          if (
            p.entry &&
            this.files &&
            p.permissions.includes("workspace-files")
          ) {
            fileConnection = await this.files.connect(p.id);
            this.fileConnections.push(fileConnection);
          }
          configured.push({
            id: p.id,
            name: p.name,
            version: p.version,
            description: p.description,
            icon: p.icon,
            cover: p.cover,
            entry: p.entry,
            permissions: p.permissions,
            agentAccess: p.agentAccess,
            source: p.source,
            reviewed: p.trust === "reviewed",
            packageRoot: p.path,
            dataConnection,
            fileConnection,
          });
        }
        if (this.child !== child || generation !== this.generation)
          throw new ServiceError(
            503,
            "APPLICATION_HOST_CHANGED",
            "应用宿主配置已更改",
          );
        const catalog = await this.rpc("configure", {
          settingsPath: this.packages.path,
          applications: configured,
          instances: this.packageId
            ? []
            : [...this.packages.instances.values()],
        });
        if (this.child === child && generation === this.generation) {
          // Bind policy to the same worker that registered and executes the tools.
          for (const app of catalog.applications) {
            const scopes = new Map<string, MewvisToolScope>();
            for (const tool of app.tools)
              scopes.set(
                tool.name,
                tool.scope === "global" ? "global" : "workspace",
              );
            this.toolScopes.set(app.id, scopes);
          }
          this.workerLifetime = new AbortController();
        }
      } catch (e) {
        await this.stop();
        throw e;
      }
    })().finally(() => {
      this.starting = undefined;
    });
    return this.starting;
  }
  async executeAgentTool(call: JsonObject, workspacePath: string) {
    await this.ensure();
    const lifetime = this.workerLifetime;
    const id = nonempty(call.applicationId, "applicationId");
    const scope = this.toolScopes
      .get(id)
      ?.get(nonempty(call.toolName, "toolName"));
    if (!lifetime || !scope)
      throw new ServiceError(403, "PERMISSION_DENIED", "应用工具未注册");
    if (scope === "workspace")
      await this.data.requireWorkspace(
        id,
        object(call.arguments).workspaceId,
        workspacePath,
      );
    lifetime.signal.throwIfAborted();
    return this.rpc("execute", call);
  }
  async invoke(method: string, params?: unknown) {
    if (method.startsWith("plugin."))
      throw new ServiceError(403, "PERMISSION_DENIED", "服务需要单独绑定");
    await this.ensure();
    return this.rpc(method, params);
  }
  async openPluginRead(binding: ReadBinding, timeoutMs: number) {
    await this.ensure();
    const lifetime = this.workerLifetime;
    if (
      !lifetime ||
      lifetime.signal.aborted ||
      (await this.rpc("plugin.read.bind", binding)) !== true ||
      lifetime.signal.aborted
    )
      throw new ServiceError(503, "PLUGIN_UNAVAILABLE", "应用服务未就绪");
    return {
      signal: lifetime.signal,
      read: (
        input: Json,
        { resource, signal }: { resource: string; signal: AbortSignal },
      ) => {
        lifetime.signal.throwIfAborted();
        return this.rpc(
          "plugin.read",
          {
            ...binding,
            input,
            resource,
            timeoutMs,
          } satisfies ReadInvocation,
          signal,
        );
      },
    };
  }
  owns(id: unknown) {
    return !!this.child && this.connection === id;
  }
  post(i: JsonObject) {
    if (
      nonempty(i.connectionId, "connectionId") !== this.connection ||
      !this.child
    )
      throw new ServiceError(409, "STALE_CONNECTION", "应用聊天连接已更换");
    const message = object(i.message);
    if (
      !["application-chat:response", "application-chat:snapshot"].includes(
        String(message.type),
      )
    )
      throw new ServiceError(400, "INVALID_ARGUMENT", "无效应用聊天响应");
    this.send(message);
    return null;
  }
  async stop() {
    this.generation++;
    const child = this.child,
      lifecycle = this.lifecycle;
    if (!child || !lifecycle) return;
    this.fail(
      new ServiceError(
        503,
        "APPLICATION_HOST_DISCONNECTED",
        "应用宿主正在重启",
      ),
    );
    const exit = await lifecycle.stop({
      jsonrpc: "2.0",
      id: randomUUID(),
      method: "shutdown",
      params: {},
    });
    if (!exit.confirmed) {
      this.quarantined = true;
      throw new ServiceError(
        503,
        "APPLICATION_HOST_QUARANTINED",
        "未确认应用宿主退出，暂时禁止启动替代进程",
      );
    }
    if (this.child === child) this.child = undefined;
  }
  async close() {
    this.closing = true;
    await this.stop();
  }
}
