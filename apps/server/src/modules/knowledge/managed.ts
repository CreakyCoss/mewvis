import { fork, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { randomBytes, randomUUID } from "node:crypto";
import {
  DEFAULT_MANAGED_KNOWLEDGE_PORT,
  KnowledgeClientSettings,
  type ClientSettings,
} from "./client-settings.js";
import { Serial } from "../../shared/serial.js";
import { ServiceError, type JsonObject } from "../../shared/validation.js";
import type { ConfigDatabase } from "../../storage/config/database.js";

class PortInUse extends Error {}
function ready(child: ChildProcess, port: number) {
  return new Promise<string>((resolve, reject) => {
    const timer = setTimeout(() => finish(), 10000);
    let occupied = false;
    function finish(url?: string) {
      clearTimeout(timer);
      child.off("message", message);
      child.off("exit", exited);
      child.off("error", exited);
      if (url) resolve(url);
      else
        reject(
          occupied
            ? new PortInUse(`端口 ${port} 已被占用，请在服务设置中更换端口。`)
            : new Error("启动失败"),
        );
    }
    function exited() {
      finish();
    }
    function message(raw: unknown) {
      if (!raw || typeof raw !== "object" || !("type" in raw)) return;
      if (raw.type === "knowledge-port-in-use") occupied = true;
      if (
        raw.type === "knowledge-ready" &&
        "url" in raw &&
        typeof raw.url === "string"
      )
        finish(raw.url);
    }
    child.on("message", message);
    child.once("error", exited);
    child.once("exit", exited);
  });
}

/** Only the child created by this host is ever stopped. A port is never used to identify a process. */
async function terminate(child: ChildProcess) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null)
    return;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(() => child.kill("SIGKILL"), 4000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    if (child.connected)
      child.send("knowledge-close", (error) => {
        if (error) child.kill();
      });
    else child.kill();
  });
}

export class ManagedKnowledge {
  private serial = new Serial();
  private settings: KnowledgeClientSettings;
  private config: ClientSettings = { mode: "disabled" };
  private running?: { child: ChildProcess; url: string; token: string };
  private sessionId?: string;
  private error?: string;
  private closed = false;
  private origins: readonly string[] = [];

  constructor(
    database: ConfigDatabase,
    private dataDir: string,
    private onChange: () => void,
  ) {
    this.settings = new KnowledgeClientSettings(database, dataDir);
  }

  initialize(origins: readonly string[]) {
    this.origins = origins;
    return this.serial.run(async () => {
      try {
        this.config = this.settings.load();
      } catch {
        this.error = "无法读取知识库连接设置。";
        return;
      }
      if (this.config.mode === "external") this.sessionId = randomUUID();
      if (
        !this.closed &&
        this.config.mode === "managed" &&
        this.config.autoStart
      )
        await this.start(this.config.port);
    });
  }

  status() {
    const config = this.config;
    return {
      defaultManagedPort: DEFAULT_MANAGED_KNOWLEDGE_PORT,
      settings:
        config.mode === "external"
          ? {
              mode: config.mode,
              endpoint: config.endpoint,
              hasToken: !!config.credential,
            }
          : config,
      running: !!this.running,
      ...(this.running ? { url: this.running.url } : {}),
      ...(this.sessionId ? { sessionId: this.sessionId } : {}),
      ...(this.error ? { error: this.error } : {}),
    };
  }

  /** Only the authenticated client requesting this exact session receives its credential. */
  connection(sessionId: unknown) {
    if (!this.closed && this.sessionId && sessionId === this.sessionId) {
      if (this.config.mode === "external")
        return {
          endpoint: this.config.endpoint,
          token: this.settings.token(this.config),
        };
      if (this.running)
        return { endpoint: this.running.url, token: this.running.token };
    }
    throw new ServiceError(409, "SESSION_CHANGED", "服务连接已变化，请刷新。");
  }

  save(input: JsonObject) {
    return this.serial.run(async () => {
      if (this.closed)
        throw new ServiceError(503, "UNAVAILABLE", "宿主正在关闭。");
      const before = this.config;
      const config = this.settings.save(input, before);
      this.config = config;
      this.error = undefined;
      // Saving the next launch preference never starts or stops a process.
      if (config.mode !== "managed") {
        await this.stop();
        if (config.mode === "external") this.sessionId = randomUUID();
      } else if (before.mode !== "managed") {
        this.sessionId = undefined;
      } else if (this.running && before.port !== config.port) {
        await this.stop();
        await this.start(config.port);
      }
      this.onChange();
      return this.status();
    });
  }

  control(action: "start" | "stop" | "restart") {
    return this.serial.run(async () => {
      if (this.closed)
        throw new ServiceError(503, "UNAVAILABLE", "宿主正在关闭。");
      if (this.config.mode !== "managed")
        throw new ServiceError(409, "NOT_MANAGED", "只能控制本地托管服务。");
      this.error = undefined;
      if (action !== "start") await this.stop();
      if (action !== "stop" && !this.running)
        await this.start(this.config.port);
      this.onChange();
      return this.status();
    });
  }

  private async start(port: number) {
    let child: ChildProcess | undefined;
    try {
      const token = randomBytes(32).toString("hex");
      child = fork(
        new URL(import.meta.resolve("@mewvis/knowledge-app/cli")),
        [
          "--port",
          String(port),
          "--config-dir",
          join(this.dataDir, "knowledge"),
          ...this.origins.flatMap((origin) => ["--client-origin", origin]),
        ],
        {
          env: { ...process.env, KNOWLEDGE_CLIENT_TOKEN: token },
          execArgv: [],
          stdio: ["ignore", "ignore", "ignore", "ipc"],
        },
      );
      const url = await ready(child, port);
      if (!child.connected) throw new Error("知识库服务已退出。");
      this.running = { child, url, token };
      this.sessionId = randomUUID();
      child.once("exit", () => {
        if (this.running?.child === child) {
          this.running = undefined;
          this.sessionId = undefined;
          this.error = "知识库服务意外退出，请重新启动。";
          this.onChange();
        }
      });
    } catch (error) {
      if (child) await terminate(child);
      this.error =
        error instanceof PortInUse
          ? error.message
          : "知识库服务启动失败，请检查安装和配置目录。";
    }
  }

  private async stop() {
    const current = this.running;
    this.running = undefined;
    this.sessionId = undefined;
    if (current) await terminate(current.child);
  }
  close() {
    this.closed = true;
    return this.serial.run(() => this.stop());
  }
}
