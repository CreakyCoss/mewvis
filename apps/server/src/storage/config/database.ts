import { DatabaseSync } from "node:sqlite";
import {
  lstatSync,
  readdirSync,
  rmdirSync,
  unlinkSync,
  chmodSync,
  closeSync,
  mkdirSync,
  openSync,
} from "node:fs";
import { join } from "node:path";
import { migrateConfig } from "./migrations.js";
import { seedWorkspaceDefaults } from "./defaults.js";
import { databaseError } from "../errors.js";

export class ConfigDatabase {
  private current?: DatabaseSync;
  setupError: string | null = null;
  get connection(): DatabaseSync {
    if (!this.current) throw new Error(this.setupError ?? "配置库已关闭");
    return this.current;
  }
  readonly path: string;
  private closed = false;

  constructor(
    private readonly dataDir: string,
    tolerateError = false,
    databasePath?: string,
  ) {
    mkdirSync(dataDir, { recursive: true, mode: 0o700 });
    this.path = databasePath ?? join(dataDir, "config.db");
    closeSync(openSync(this.path, "a", 0o600));
    if (process.platform !== "win32") chmodSync(this.path, 0o600);
    try {
      this.initialize();
    } catch (error) {
      if (!tolerateError) throw error;
    }
  }

  initialize() {
    if (this.current) return;
    try {
      this.current = new DatabaseSync(this.path);
      this.closed = false;
      // Keep lock waits bounded so local configuration access cannot stall Agent supervision.
      this.connection.exec(
        "PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 100;",
      );
      const retiredIndex = migrateConfig(this.connection);
      if (retiredIndex && this.path === join(this.dataDir, "config.db"))
        removeRetiredIndex(this.dataDir);
      this.transaction(() => seedWorkspaceDefaults(this.connection));
      this.setupError = null;
    } catch (error) {
      this.current?.close();
      this.current = undefined;
      this.setupError =
        error instanceof Error ? error.message : "配置库初始化失败";
      throw error;
    }
  }

  transaction<T>(work: () => T): T {
    this.connection.exec("BEGIN IMMEDIATE");
    try {
      const result = work();
      this.connection.exec("COMMIT");
      return result;
    } catch (error) {
      this.connection.exec("ROLLBACK");
      throw error;
    }
  }

  close() {
    if (this.closed) return;
    this.current?.close();
    this.current = undefined;
    this.closed = true;
  }
}

/** Never send SQL or bound configuration values (including credentials) to HTTP clients. */
export function settingsOperation<T>(work: () => T): T {
  try {
    return work();
  } catch (error) {
    throw databaseError(error, "SETTINGS");
  }
}

// Only the old host-owned cache is disposable. Never follow a redirected rag directory,
// remove a source directory, or infer ownership from a filename alone.
function removeRetiredIndex(dataDir: string) {
  const dir = join(dataDir, "rag");
  const file = join(dir, "index.sqlite");
  try {
    if (!lstatSync(dir, { throwIfNoEntry: false })?.isDirectory()) return;
    // rmdir is deliberately non-recursive, including when a file appears after the check.
    const removeIfEmpty = () => {
      if (readdirSync(dir).length === 0) rmdirSync(dir);
    };
    const index = lstatSync(file, { throwIfNoEntry: false });
    if (!index) return removeIfEmpty();
    if (!index.isFile()) return;
    const sidecars = ["-wal", "-shm", "-journal"].map(
      (suffix) => file + suffix,
    );
    if (
      sidecars.some((path) =>
        lstatSync(path, { throwIfNoEntry: false })?.isSymbolicLink(),
      )
    )
      return;
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((row) => String(row.name));
      if (
        !["rag_chunks", "rag_documents", "rag_index_state"].every((name) =>
          tables.includes(name),
        ) ||
        tables.some(
          (name) => !name.startsWith("rag_") && !name.startsWith("sqlite_"),
        )
      )
        return;
      // Check the old data layout as well as the names before deleting a file.
      db.prepare(
        "SELECT document_id,chunk_index,content_hash FROM rag_chunks LIMIT 0",
      ).all();
      db.prepare(
        "SELECT source_id,content_hash FROM rag_documents LIMIT 0",
      ).all();
      db.prepare(
        "SELECT source_fingerprint,chunk_count FROM rag_index_state LIMIT 0",
      ).all();
    } finally {
      db.close();
    }
    unlinkSync(file);
    for (const sidecar of sidecars) {
      if (lstatSync(sidecar, { throwIfNoEntry: false })?.isFile())
        unlinkSync(sidecar);
    }
    removeIfEmpty();
  } catch {
    // A locked or unreadable cache must not block opening the host configuration.
    console.warn("无法清理旧知识库索引，已保留未清理的文件。");
  }
}
