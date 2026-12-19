import { fork, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { Knowledge, type KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
import { Serial } from "../../shared/serial.js";
import {
  invalid,
  object,
  onlyKeys,
  ServiceError,
  type JsonObject,
} from "../../shared/validation.js";
import type { ConfigDatabase } from "../../storage/config/database.js";

function settings(input: JsonObject) {
  onlyKeys(input, ["enabled", "port"]);
  const { enabled, port } = input;
  if (
    typeof enabled !== "boolean" ||
    typeof port !== "number" ||
    !Number.isInteger(port) ||
    port < 0 ||
    port > 65535
  )
    invalid("请指定是否随宿主启动，并填写 0 至 65535 的整数端口。");
  return { enabled, port };
}

class PortInUse extends Error {}
function ready(child: ChildProcess) {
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
            ? new PortInUse("该端口已被占用，请更换端口或使用 0。")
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
  private config = { enabled: false, port: 0 };
  private running?: {
    child: ChildProcess;
    knowledge: KnowledgeWorkspace;
    url: string;
  };
  private error?: string;
  private closed = false;
  private frameOrigins: readonly string[] = [];
  constructor(
    private database: ConfigDatabase,
    private dataDir: string,
  ) {}

  initialize(frameOrigins: readonly string[]) {
    this.frameOrigins = frameOrigins;
    return this.serial.run(async () => {
      try {
        const raw = this.database.connection
          .prepare(
            "SELECT value_json FROM knowledge_settings WHERE key='managedService'",
          )
          .get()?.value_json;
        if (raw) this.config = settings(object(JSON.parse(String(raw))));
      } catch {
        this.error = "无法读取知识库启动设置。";
        return;
      }
      if (!this.closed && this.config.enabled) await this.start();
    });
  }
  status() {
    return {
      ...this.config,
      running: !!this.running,
      ...(this.running ? { url: this.running.url } : {}),
      ...(this.error ? { error: this.error } : {}),
    };
  }
  save(input: JsonObject) {
    const config = settings(input);
    return this.serial.run(async () => {
      if (this.closed)
        throw new ServiceError(503, "UNAVAILABLE", "宿主正在关闭。");
      this.database.connection
        .prepare(
          "INSERT INTO knowledge_settings (key,value_json,updated_at) VALUES('managedService',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at",
        )
        .run(JSON.stringify(config), Date.now());
      const restart = config.port !== this.config.port;
      this.config = config;
      this.error = undefined;
      if (!config.enabled || restart) await this.stop();
      if (config.enabled && !this.running) await this.start();
      return this.status();
    });
  }
  async listBases() {
    const client = this.running?.knowledge;
    if (!client)
      throw new ServiceError(503, "UNAVAILABLE", "知识库服务未启动。");
    return client.bases.list();
  }
  private async start() {
    let child: ChildProcess | undefined;
    try {
      child = fork(
        new URL(import.meta.resolve("@mewvis/knowledge-app/cli")),
        [
          "--port",
          String(this.config.port),
          "--config-dir",
          join(this.dataDir, "knowledge"),
          ...this.frameOrigins.flatMap((origin) => ["--frame-origin", origin]),
        ],
        { execArgv: [], stdio: ["ignore", "ignore", "ignore", "ipc"] },
      );
      const url = await ready(child);
      const knowledge = await Knowledge.connect({
        endpoint: url,
        token: process.env.KNOWLEDGE_API_TOKEN,
        signal: AbortSignal.timeout(5000),
      });
      if (!child.connected) {
        await knowledge.close();
        throw new Error("知识库服务已退出。");
      }
      this.running = { child, knowledge, url };
      child.once("exit", () => {
        if (this.running?.child === child) {
          this.running = undefined;
          this.error = "知识库服务意外退出，重新保存可再次启动。";
          void knowledge.close();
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
    if (current)
      try {
        await current.knowledge.close();
      } finally {
        await terminate(current.child);
      }
  }
  close() {
    this.closed = true;
    return this.serial.run(() => this.stop());
  }
}
