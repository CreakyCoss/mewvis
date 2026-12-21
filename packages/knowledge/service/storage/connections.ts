import { DatabaseSync } from "node:sqlite";
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import {
  mkdirSync,
  openSync,
  closeSync,
  lstatSync,
  chmodSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import type { ConnectionInput, KnowledgeMetadata } from "@mewvis/knowledge-sdk";
import { fail } from "../util.js";

export interface StoredConnection extends ConnectionInput {
  id: string;
  version: string;
}
type Row = {
  id: string;
  name: string;
  provider: string;
  version: string;
  settings: Uint8Array;
};

/** 配置与业务数据分开存放。密钥只在保存第一条记录时生成。 */
export class ConnectionStore {
  private readonly db: DatabaseSync;
  constructor(private readonly directory: string) {
    mkdirSync(directory, { recursive: true, mode: 0o700 });
    if (!lstatSync(directory).isDirectory())
      throw Error("无效的服务配置目录。");
    const path = join(directory, "config.db");
    try {
      closeSync(openSync(path, "wx", 0o600));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.nlink !== 1)
      throw Error("无效的服务配置数据库。");
    if (process.platform !== "win32") chmodSync(path, 0o600);
    this.db = new DatabaseSync(path);
    try {
      this.db.exec(`PRAGMA busy_timeout=3000;
      CREATE TABLE IF NOT EXISTS connections (
       id TEXT PRIMARY KEY, name TEXT NOT NULL, provider TEXT NOT NULL,
       settings BLOB NOT NULL, version TEXT NOT NULL
      ) STRICT;`);
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  // SQLite changes data_version only when a different connection commits.
  get revision() {
    return this.db.prepare("PRAGMA data_version").get()?.data_version;
  }
  versions() {
    return new Map(
      this.db
        .prepare("SELECT id,version FROM connections")
        .all()
        .map((row) => [String(row.id), String(row.version)]),
    );
  }
  private key(create = false) {
    const file = join(this.directory, "credentials.key");
    if (create && !this.db.prepare("SELECT 1 FROM connections LIMIT 1").get()) {
      try {
        writeFileSync(file, randomBytes(32), { mode: 0o600, flag: "wx" });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
    const stat = lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size !== 32)
      throw Error("无效的凭据密钥。");
    return readFileSync(file);
  }
  private decode(row: Row): StoredConnection {
    try {
      const { id, name, provider, version, settings } = row;
      const cipher = createDecipheriv(
        "aes-256-gcm",
        this.key(),
        settings.subarray(0, 12),
      );
      cipher.setAAD(Buffer.from(JSON.stringify([id, provider, version])));
      cipher.setAuthTag(settings.subarray(12, 28));
      const config = JSON.parse(
        Buffer.concat([
          cipher.update(settings.subarray(28)),
          cipher.final(),
        ]).toString(),
      ) as KnowledgeMetadata;
      return { id, name, provider, config, version };
    } catch {
      return fail("NOT_READY", "无法读取连接配置，请检查服务配置目录及密钥。");
    }
  }
  // Older installations could save the page's read-only example as a connection.
  list() {
    return this.db
      .prepare(
        "SELECT * FROM connections WHERE provider <> 'mock' ORDER BY rowid",
      )
      .all()
      .map((row) => this.decode(row as unknown as Row));
  }
  get(id: string) {
    const row = this.db.prepare("SELECT * FROM connections WHERE id=?").get(id);
    if (!row || row.provider === "mock")
      return fail("NOT_FOUND", "连接不存在。");
    return this.decode(row as unknown as Row);
  }
  save(input: ConnectionInput, previous?: StoredConnection): StoredConnection {
    const id = previous?.id ?? randomUUID(),
      version = randomUUID();
    const { name, provider, config } = input;
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.key(true), iv);
    cipher.setAAD(Buffer.from(JSON.stringify([id, provider, version])));
    const data = Buffer.concat([
      cipher.update(JSON.stringify(config)),
      cipher.final(),
    ]);
    const settings = Buffer.concat([iv, cipher.getAuthTag(), data]);
    if (previous) {
      const { changes } = this.db
        .prepare(
          "UPDATE connections SET name=?,settings=?,version=? WHERE id=? AND version=?",
        )
        .run(name, settings, version, id, previous.version);
      if (!changes) fail("CONFLICT", "连接已被修改，请刷新。");
    } else
      this.db
        .prepare(
          "INSERT INTO connections (id,name,provider,settings,version) VALUES (?,?,?,?,?)",
        )
        .run(id, name, provider, settings, version);
    return { id, name, provider, config, version };
  }
  remove(id: string) {
    if (!this.db.prepare("DELETE FROM connections WHERE id=?").run(id).changes)
      fail("NOT_FOUND", "连接不存在。");
  }
  close() {
    this.db.close();
  }
}
