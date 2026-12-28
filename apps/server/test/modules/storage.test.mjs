import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  readFile,
  mkdir,
  writeFile,
  access,
} from "node:fs/promises";
import { tmpdir, homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { KnowledgeClientSettings } from "../../dist/modules/knowledge/client-settings.js";
import { ConfigDatabase } from "../../dist/storage/config/database.js";
import {
  configSchema,
  configTables,
  CONFIG_SCHEMA_VERSION,
} from "../../dist/storage/config/schema.js";
import { LlmRepository } from "../../dist/modules/settings/llm-repository.js";
import {
  runtimeConfig,
  runtimeEnvironment,
  desktopRuntimeDirectory,
} from "../../dist/config/runtime.js";
const rust = (path) =>
  readFile(new URL(`../support/legacy-rust/${path}`, import.meta.url), "utf8");
const norm = (s) => s.replace(/\s+/g, " ").trim();

test("Node uses original product and Tauri runtime paths without creating files", () => {
  const config = runtimeConfig({ env: {} });
  if (!process.env.MEWVIS_SERVER_DATA_DIR)
    assert.equal(config.dataDir, join(homedir(), ".mewvis"));
  assert.equal(
    desktopRuntimeDirectory("com.mewvis.desktop", "darwin", "/home", {}),
    "/home/Library/Application Support/com.mewvis.desktop",
  );
  assert.equal(
    desktopRuntimeDirectory("app", "linux", "/home", { XDG_DATA_HOME: "/xdg" }),
    "/xdg/app",
  );
  const isolated = runtimeConfig({ dataDir: "/temporary/test" });
  assert.equal(
    runtimeEnvironment(isolated).PI_CODING_AGENT_DIR,
    "/temporary/test/pi-agent",
  );
  if (
    !process.env.MEWVIS_SERVER_DATA_DIR &&
    !process.env.MEWVIS_SERVER_RUNTIME_DATA_DIR
  )
    assert.equal(
      config.runtimeDataDir,
      desktopRuntimeDirectory("com.mewvis.desktop"),
    );
});

test("retained config SQL definitions match the legacy Rust snapshot", async () => {
  const source = await rust("db/schema.rs");
  const definitions = [
    ...source.matchAll(
      /name: "(\w+)",\s*columns: &\[([\s\S]*?)\],\s*create_sql: r#"([\s\S]*?)"#/g,
    ),
  ];
  const retained = configTables.filter(
    (table) =>
      !["knowledge_service_settings", "user_preferences"].includes(table.name),
  );
  assert.equal(definitions.length - 5, retained.length);
  for (const [_, name, cols, sql] of definitions) {
    if (
      name === "ai_agents" ||
      name.startsWith("knowledge_") ||
      name === "embedding_profiles"
    )
      continue;
    const table = configTables.find((t) => t.name === name);
    assert.deepEqual(
      table.columns.filter(
        (column) =>
          !["capabilities_json", "limits_json", "configuration_json"].includes(
            column,
          ),
      ),
      [...cols.matchAll(/"(\w+)"/g)]
        .map((m) => m[1])
        .filter(
          (column) => name !== "provider_models" || column !== "is_enabled",
        ),
    );
    const retainedSql =
      name === "provider_models"
        ? sql.replace(/\s*is_enabled INTEGER DEFAULT 1,/, "")
        : sql;
    assert.equal(
      norm(
        table.sql.replace(
          /\s*(?:capabilities_json|limits_json|configuration_json) TEXT,/g,
          "",
        ),
      ),
      norm(retainedSql),
    );
  }
  assert.match(
    await rust("db/migrations/version.rs"),
    /CONFIG_SCHEMA_VERSION: i64 = 25;/,
  );
});

// Keep retired table layouts in the historical fixture only.
const historicalKnowledge = [
  ...(await rust("db/schema.rs")).matchAll(
    /name: "(\w+)",\s*columns: &\[[\s\S]*?\],\s*create_sql: r#"([\s\S]*?)"#/g,
  ),
]
  .filter(
    ([, name]) =>
      name.startsWith("knowledge_") || name === "embedding_profiles",
  )
  .map(([, , sql]) => sql)
  .join(";\n");

export function legacyFixture(db, version) {
  db.exec(configSchema);
  db.exec("DROP TABLE knowledge_service_settings; DROP TABLE user_preferences");
  db.exec(historicalKnowledge);
  db.exec(
    "ALTER TABLE provider_models ADD COLUMN is_enabled INTEGER DEFAULT 1",
  );
  db.exec(
    "DROP TABLE agent_definitions; CREATE TABLE ai_agents (id TEXT PRIMARY KEY, name TEXT NOT NULL, avatar TEXT NOT NULL, description TEXT, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  );
  db.exec(
    "INSERT INTO ai_agents VALUES ('old-role','Old role','pen','Do not migrate',1,2)",
  );
  const drop = (table, col) =>
    db.exec(`ALTER TABLE ${table} DROP COLUMN ${col}`);
  if (version < 29) drop("provider_models", "configuration_json");
  if (version < 28) {
    drop("provider_models", "capabilities_json");
    drop("provider_models", "limits_json");
  }
  if (version < 25) drop("provider_models", "thinking_json");
  if (version < 24) drop("knowledge_collections", "source_directory");
  if (version < 23) drop("knowledge_collections", "embedding_profile_id");
  if (version < 18)
    db.exec(
      "ALTER TABLE skill_groups ADD COLUMN disabled INTEGER NOT NULL DEFAULT 0",
    );
  if (version < 17) drop("skill_group_skills", "disabled");
  if (version < 16)
    db.exec(
      "ALTER TABLE ai_agents ADD COLUMN provider_id TEXT; ALTER TABLE ai_agents ADD COLUMN model_id TEXT",
    );
  if (version === 14)
    db.exec(
      "ALTER TABLE skill_groups ADD COLUMN is_default INTEGER NOT NULL DEFAULT 0",
    );
  if (version < 11)
    db.exec("ALTER TABLE embedding_profiles ADD COLUMN provider_id TEXT");
  if (version < 10) drop("embedding_profiles", "api_key");
  if (version < 9) drop("provider_models", "is_one_million_context");
  if (version < 8)
    db.exec(
      "ALTER TABLE llm_providers RENAME COLUMN provider TO vendor; ALTER TABLE llm_providers RENAME COLUMN api_format TO provider; ALTER TABLE llm_providers RENAME COLUMN api_endpoint TO base_url",
    );
  if (version < 7) drop("collaboration_workflows", "steps_json");
  if (version < 5) drop("embedding_profiles", "base_url");
  db.exec(`INSERT INTO skill_groups(id,name,created_at,updated_at) VALUES('group','keep',1,1);
    INSERT INTO skill_group_skills(group_id,skill_name,created_at) VALUES('group','upload:keep',99);
    INSERT INTO stories VALUES('story','keep','/story',1,1);
    INSERT INTO embedding_profiles(id,name,provider_kind,model_id,dimensions,created_at,updated_at) VALUES('profile','keep','ollama','fixture',3,1,1);
    INSERT INTO knowledge_collections(id,name,created_at,updated_at) VALUES('collection','keep',1,1);
    INSERT INTO knowledge_sources(id,kind,uri,title,created_at,updated_at) VALUES('source','directory','/knowledge','keep',1,1);
    INSERT INTO knowledge_collection_sources VALUES('collection','source',1);
    PRAGMA user_version=${version};`);
}

test("every Rust schema version v3–v25 upgrades without losing skill memberships and preserves physical column order", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-shared-schema-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (let version = 3; version <= 25; version++) {
    const dir = join(root, String(version));
    const { mkdir } = await import("node:fs/promises");
    await mkdir(dir);
    let raw = new DatabaseSync(join(dir, "config.db"));
    legacyFixture(raw, version);
    raw.close();
    const config = new ConfigDatabase(dir),
      db = config.connection;
    try {
      assert.equal(
        db.prepare("PRAGMA user_version").get().user_version,
        CONFIG_SCHEMA_VERSION,
      );
      assert.equal(
        db
          .prepare(
            "SELECT COUNT(*) AS n FROM sqlite_master WHERE name='ai_agents'",
          )
          .get().n,
        0,
      );
      assert.equal(
        db.prepare("SELECT COUNT(*) AS n FROM agent_definitions").get().n,
        0,
      );
      assert.equal(db.prepare("PRAGMA application_id").get().application_id, 0);
      assert.equal(
        db.prepare("SELECT created_at FROM skill_group_skills").get()
          .created_at,
        99,
        `version ${version}`,
      );
      assert.equal(
        db.prepare("SELECT COUNT(*) AS n FROM stories").get().n,
        version < 21 ? 0 : 1,
      );
      assert.deepEqual(
        db
          .prepare(
            "SELECT name FROM sqlite_master WHERE name IN ('knowledge_sources','knowledge_collections','knowledge_collection_sources','embedding_profiles','knowledge_settings')",
          )
          .all(),
        [],
      );
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
    } finally {
      config.close();
    }
  }
});

test("retiring model enablement preserves every configured model and its settings", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-model-enable-upgrade-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const version of [0, 26]) {
    const dir = join(root, String(version));
    const { mkdir } = await import("node:fs/promises");
    await mkdir(dir);
    const raw = new DatabaseSync(join(dir, "config.db"));
    raw.exec(configSchema);
    raw.exec(`ALTER TABLE provider_models ADD COLUMN is_enabled INTEGER DEFAULT 1;
      INSERT INTO llm_providers VALUES ('provider', 'Provider', 'custom', 'openai-completions', 'fixture-key', NULL, 1, 1, 2);
      INSERT INTO provider_models (id, provider_id, model_id, model_name, is_one_million_context, thinking_json, created_at, updated_at, is_enabled)
      VALUES ('first', 'provider', 'first-model', 'First', 0, NULL, 3, 4, 1),
             ('second', 'provider', 'second-model', 'Second', 1, '{"levels":[{"value":"custom","label":"Custom"}],"defaultLevel":"custom"}', 5, 6, 0);
      PRAGMA user_version=${version};`);
    const query =
      "SELECT id, provider_id, model_id, model_name, is_one_million_context, thinking_json, created_at, updated_at FROM provider_models ORDER BY id";
    const original = raw.prepare(query).all();
    raw.close();
    const migrated = new ConfigDatabase(dir);
    try {
      const db = migrated.connection;
      assert.deepEqual(db.prepare(query).all(), original);
      assert.equal(
        db
          .prepare("PRAGMA table_info(provider_models)")
          .all()
          .some((column) => column.name === "is_enabled"),
        false,
      );
      assert.equal(
        db.prepare("PRAGMA user_version").get().user_version,
        CONFIG_SCHEMA_VERSION,
      );
      assert.deepEqual(db.prepare("PRAGMA foreign_key_check").all(), []);
      const models = new LlmRepository(migrated).read().providers[0].models;
      assert.deepEqual(
        models.map((model) => model.id),
        ["first", "second"],
      );
      assert.equal(
        models.some((model) => Object.hasOwn(model, "isEnabled")),
        false,
      );
      assert.equal(models[1].isOneMillionContext, true);
      assert.equal(models[1].thinking.defaultLevel, "custom");
    } finally {
      migrated.close();
    }
  }
});

test("v27 model settings upgrade additively and retain API credentials, model IDs and thinking", async (t) => {
  const root = await mkdtemp(
    join(tmpdir(), "mewvis-model-capability-upgrade-"),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const raw = new DatabaseSync(join(root, "config.db"));
  raw.exec(configSchema);
  raw.exec(`ALTER TABLE provider_models DROP COLUMN capabilities_json;
    ALTER TABLE provider_models DROP COLUMN limits_json;
    ALTER TABLE provider_models DROP COLUMN configuration_json;
    INSERT INTO llm_providers VALUES ('p', 'Provider', 'deepseek', 'openai-completions', 'fixture-secret', 'https://api.deepseek.com', 1, 10, 20);
    INSERT INTO provider_models VALUES ('m', 'p', 'deepseek-v4-flash', 'Existing', 1, '{"levels":[{"value":"high","label":"High"}],"defaultLevel":"high"}', 30, 40);
    PRAGMA user_version=27;`);
  raw.close();
  const migrated = new ConfigDatabase(root);
  try {
    const provider = new LlmRepository(migrated).read().providers[0];
    assert.equal(provider.apiKey, "fixture-secret");
    assert.equal(provider.models[0].modelId, "deepseek-v4-flash");
    assert.equal(provider.models[0].isOneMillionContext, true);
    assert.equal(provider.models[0].thinking.defaultLevel, "high");
    assert.equal(provider.models[0].createdAt, 30);
    assert.equal(provider.models[0].capabilities, null);
    assert.equal(provider.models[0].limits, null);
    assert.deepEqual(
      migrated.connection.prepare("PRAGMA foreign_key_check").all(),
      [],
    );
  } finally {
    migrated.close();
  }
});

test("v28 model configuration migration preserves existing capabilities and limits", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-model-purpose-upgrade-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const raw = new DatabaseSync(join(root, "config.db"));
  raw.exec(configSchema);
  raw.exec(`ALTER TABLE provider_models DROP COLUMN configuration_json;
    INSERT INTO llm_providers VALUES ('p', 'Provider', 'custom', 'openai-completions', 'fixture-key', 'https://example.com/v1', 1, 10, 20);
    INSERT INTO provider_models VALUES ('m', 'p', 'custom-id', 'Saved name', 0, NULL, '{"operations":["chat"],"input":["text"],"output":["text"],"reasoning":false,"toolCalling":true}', '{"contextWindow":32000,"maxTokens":4000}', 30, 40);
    PRAGMA user_version=28;`);
  raw.close();
  const migrated = new ConfigDatabase(root);
  try {
    const model = new LlmRepository(migrated).read().providers[0].models[0];
    assert.equal(model.configuration, null);
    assert.equal(model.modelName, "Saved name");
    assert.equal(model.createdAt, 30);
    assert.deepEqual(model.capabilities.input, ["text"]);
    assert.equal(model.capabilities.reasoning, false);
    assert.deepEqual(model.limits, { contextWindow: 32000, maxTokens: 4000 });
  } finally {
    migrated.close();
  }
});

test("v29 upgrade materializes previously implicit defaults without changing user values or timestamps", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-model-defaults-upgrade-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const raw = new DatabaseSync(join(root, "config.db"));
  raw.exec(configSchema);
  raw.exec(`INSERT INTO llm_providers VALUES ('p', 'Provider', 'deepseek', 'openai-completions', 'fixture-key', 'https://example.com/v1', 1, 10, 20);
    INSERT INTO provider_models (id, provider_id, model_id, model_name, is_one_million_context, created_at, updated_at)
      VALUES ('inherited', 'p', 'deepseek-flash', 'My Flash', 0, 30, 40);
    INSERT INTO provider_models VALUES ('custom', 'p', 'deepseek-v4-pro', 'My Pro', 0, '{"levels":[{"value":"mine","label":"Mine"}],"defaultLevel":"mine"}', '{"operations":["chat"],"input":["text"],"output":["text"],"reasoning":false,"toolCalling":false}', '{"contextWindow":32000,"maxTokens":4000}', NULL, 50, 60);
    PRAGMA user_version=29;`);
  raw.close();
  const migrated = new ConfigDatabase(root);
  let saved;
  try {
    const models = new LlmRepository(migrated).read().providers[0].models;
    const inherited = models.find((model) => model.id === "inherited");
    assert.equal(inherited.modelName, "My Flash");
    assert.equal(inherited.createdAt, 30);
    assert.equal(inherited.updatedAt, 40);
    assert.deepEqual(inherited.capabilities.input, ["text", "image"]);
    assert.equal(inherited.limits.contextWindow, 1000000);
    assert.equal(inherited.thinking.defaultLevel, "high");
    const custom = models.find((model) => model.id === "custom");
    assert.equal(custom.thinking.defaultLevel, "mine");
    assert.equal(custom.capabilities.reasoning, false);
    assert.deepEqual(custom.limits, { contextWindow: 32000, maxTokens: 4000 });
    assert.equal(custom.updatedAt, 60);
    saved = models;
  } finally {
    migrated.close();
  }
  const reopened = new ConfigDatabase(root);
  try {
    assert.deepEqual(
      new LlmRepository(reopened).read().providers[0].models,
      saved,
    );
  } finally {
    reopened.close();
  }
});

test("failed historical upgrade rolls back all changes and leaves version/data intact", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "mewvis-shared-rollback-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  let raw = new DatabaseSync(join(root, "config.db"));
  legacyFixture(raw, 14);
  raw.exec(
    "ALTER TABLE llm_providers ADD COLUMN unexpected TEXT; CREATE TABLE extension_state(v TEXT); INSERT INTO extension_state VALUES('keep')",
  );
  raw.close();
  assert.throws(() => new ConfigDatabase(root), /表结构不兼容/);
  raw = new DatabaseSync(join(root, "config.db"));
  try {
    assert.equal(raw.prepare("PRAGMA user_version").get().user_version, 14);
    assert.equal(raw.prepare("SELECT name FROM stories").get().name, "keep");
    assert.equal(
      raw.prepare("SELECT created_at FROM skill_group_skills").get().created_at,
      99,
    );
    assert.equal(raw.prepare("SELECT v FROM extension_state").get().v, "keep");
  } finally {
    raw.close();
  }
});

test("v30 keeps the independent client, removes old bindings and only discards an identified host cache", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "retire-knowledge-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  for (const layout of ["index", "mixed", "unknown", "empty"]) {
    const dir = join(root, layout),
      rag = join(dir, "rag"),
      file = join(rag, "index.sqlite");
    await mkdir(rag, { recursive: true });
    const fresh = new ConfigDatabase(dir);
    const raw = fresh.connection;
    const settings = new KnowledgeClientSettings(fresh, dir);
    const config = JSON.stringify(
      settings.save(
        {
          mode: "external",
          endpoint: "https://example.test",
          token: "keep-this-token",
        },
        settings.load(),
      ),
    );
    assert.ok(!config.includes("keep-this-token"));
    raw.exec(historicalKnowledge);
    raw.exec(
      "INSERT INTO knowledge_settings SELECT * FROM knowledge_service_settings; DROP TABLE knowledge_service_settings",
    );
    raw.exec(`INSERT INTO knowledge_settings VALUES ('storageDirectory','"/source"',1);
      INSERT INTO agent_definitions VALUES ('a','{"name":"A","knowledgeCollectionIds":["old"]}',1,1);
      PRAGMA user_version=30;`);
    fresh.close();
    if (layout === "mixed")
      await writeFile(join(rag, "original.txt"), "user file");
    if (layout !== "empty") {
      const index = new DatabaseSync(file);
      index.exec(
        layout === "unknown"
          ? "CREATE TABLE unrelated(id)"
          : "CREATE TABLE rag_chunks(document_id,chunk_index,content_hash); CREATE TABLE rag_documents(source_id,content_hash); CREATE TABLE rag_index_state(source_fingerprint,chunk_count)",
      );
      index.close();
    }
    const upgraded = new ConfigDatabase(dir);
    try {
      assert.deepEqual(
        upgraded.connection
          .prepare("SELECT key,value_json FROM knowledge_service_settings")
          .all()
          .map((r) => [r.key, r.value_json]),
        [["knowledgeClient", config]],
      );
      assert.deepEqual(
        JSON.parse(
          upgraded.connection
            .prepare("SELECT definition_json FROM agent_definitions")
            .get().definition_json,
        ),
        { name: "A", knowledgeCollectionIds: [] },
      );
      const client = new KnowledgeClientSettings(upgraded, dir);
      assert.equal(client.token(client.load()), "keep-this-token");
      assert.deepEqual(
        upgraded.connection
          .prepare(
            "SELECT name FROM sqlite_master WHERE type='table' AND (name LIKE 'knowledge_%' OR name='embedding_profiles')",
          )
          .all()
          .map((t) => t.name),
        ["knowledge_service_settings"],
      );
      if (layout === "unknown") await access(file);
      else await assert.rejects(access(file), { code: "ENOENT" });
      if (layout === "mixed")
        assert.equal(
          await readFile(join(rag, "original.txt"), "utf8"),
          "user file",
        );
      if (layout === "empty" || layout === "index")
        await assert.rejects(access(rag), { code: "ENOENT" });
    } finally {
      upgraded.close();
    }
  }
});

test("v31 opens with an empty preferences table and keeps existing settings intact", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "mewvis-preferences-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const raw = new DatabaseSync(join(dir, "config.db"));
  raw.exec(configSchema);
  raw.exec(`DROP TABLE user_preferences;
    INSERT INTO knowledge_service_settings VALUES ('knowledgeClient','{"mode":"disabled"}',9);
    PRAGMA user_version = 31;`);
  raw.close();
  const config = new ConfigDatabase(dir);
  try {
    const db = config.connection;
    assert.equal(
      db.prepare("PRAGMA user_version").get().user_version,
      CONFIG_SCHEMA_VERSION,
    );
    assert.deepEqual(
      db
        .prepare("PRAGMA table_info(user_preferences)")
        .all()
        .map((c) => c.name),
      ["key", "value_json", "updated_at"],
    );
    assert.equal(
      db.prepare("SELECT COUNT(*) AS n FROM user_preferences").get().n,
      0,
    );
    assert.equal(
      db
        .prepare(
          "SELECT value_json FROM knowledge_service_settings WHERE key='knowledgeClient'",
        )
        .get().value_json,
      '{"mode":"disabled"}',
    );
  } finally {
    config.close();
  }
});
