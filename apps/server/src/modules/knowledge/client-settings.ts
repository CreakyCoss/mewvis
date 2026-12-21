import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { lstatSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  invalid,
  object,
  onlyKeys,
  ServiceError,
  type JsonObject,
} from "../../shared/validation.js";
import {
  settingsOperation,
  type ConfigDatabase,
} from "../../storage/config/database.js";

// The standalone knowledge service listens on 4317 by default.
export const DEFAULT_MANAGED_KNOWLEDGE_PORT = 4318;

export type ClientSettings =
  | { mode: "disabled" }
  | { mode: "managed"; port: number; autoStart: boolean }
  | { mode: "external"; endpoint: string; credential?: string };

function endpoint(value: unknown) {
  if (typeof value !== "string" || !URL.canParse(value))
    invalid("请输入有效的知识库服务地址。");
  const url = new URL(value);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    !["/", "/api/knowledge", "/api/knowledge/"].includes(url.pathname)
  )
    invalid("请填写服务根地址，访问令牌请单独填写。");
  return url.origin;
}

/** The host owns only the service credential. Provider secrets remain in the service. */
export class KnowledgeClientSettings {
  private keyPath: string;
  constructor(
    private database: ConfigDatabase,
    dataDir: string,
  ) {
    this.keyPath = join(dataDir, "knowledge-client.key");
  }

  private key(create: boolean) {
    if (create) {
      try {
        writeFileSync(this.keyPath, randomBytes(32), {
          mode: 0o600,
          flag: "wx",
        });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
    const stat = lstatSync(this.keyPath);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size !== 32)
      throw Error("凭证密钥无效。");
    return readFileSync(this.keyPath);
  }

  private seal(address: string, token: string) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key(true), iv);
    cipher.setAAD(Buffer.from(address));
    const bytes = Buffer.concat([cipher.update(token), cipher.final()]);
    return Buffer.concat([iv, cipher.getAuthTag(), bytes]).toString("base64");
  }

  token(settings: Extract<ClientSettings, { mode: "external" }>) {
    if (!settings.credential) return undefined;
    try {
      const data = Buffer.from(settings.credential, "base64");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        this.key(false),
        data.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(settings.endpoint));
      cipher.setAuthTag(data.subarray(12, 28));
      return Buffer.concat([
        cipher.update(data.subarray(28)),
        cipher.final(),
      ]).toString();
    } catch {
      throw new ServiceError(
        409,
        "CREDENTIAL_UNAVAILABLE",
        "无法读取服务凭证，请重新填写访问令牌。",
      );
    }
  }

  private parse(input: JsonObject, previous?: ClientSettings): ClientSettings {
    const { mode, autoStart } = input;
    if (mode === "disabled") {
      onlyKeys(input, ["mode"]);
      return { mode };
    }
    if (mode === "managed") {
      onlyKeys(input, ["mode", "port", "autoStart"]);
      // Previously saved settings used 0 for automatic allocation.
      const port =
        input.port === undefined || input.port === 0
          ? DEFAULT_MANAGED_KNOWLEDGE_PORT
          : input.port;
      if (
        typeof autoStart !== "boolean" ||
        typeof port !== "number" ||
        !Number.isInteger(port) ||
        port < 1 ||
        port > 65535
      )
        invalid("请指定是否随应用启动，并填写 1 至 65535 的整数端口。");
      return { mode, port, autoStart };
    }
    if (mode !== "external") invalid("请选择知识库服务的连接方式。");
    const address = endpoint(input.endpoint);
    if (!previous) {
      onlyKeys(input, ["mode", "endpoint", "credential"]);
      const { credential } = input;
      if (credential !== undefined && typeof credential !== "string")
        invalid("凭证格式错误。");
      return { mode, endpoint: address, credential };
    }
    onlyKeys(input, ["mode", "endpoint", "token"]);
    const { token } = input;
    if (
      token !== undefined &&
      (typeof token !== "string" || !/^[!-~]{0,4096}$/.test(token))
    )
      invalid("访问令牌格式错误。");
    const credential =
      token === undefined &&
      previous.mode === mode &&
      previous.endpoint === address
        ? previous.credential
        : token
          ? this.seal(address, token)
          : undefined;
    return { mode, endpoint: address, credential };
  }

  load(): ClientSettings {
    const raw = this.database.connection
      .prepare(
        "SELECT value_json FROM knowledge_service_settings WHERE key='knowledgeClient'",
      )
      .get()?.value_json;
    return raw
      ? this.parse(object(JSON.parse(String(raw))))
      : { mode: "disabled" };
  }

  save(input: JsonObject, previous: ClientSettings) {
    return settingsOperation(() => {
      const settings = this.parse(input, previous);
      this.database.connection
        .prepare(
          "INSERT INTO knowledge_service_settings (key,value_json,updated_at) VALUES('knowledgeClient',?,?) ON CONFLICT(key) DO UPDATE SET value_json=excluded.value_json,updated_at=excluded.updated_at",
        )
        .run(JSON.stringify(settings), Date.now());
      return settings;
    });
  }
}
