import {
  isAppearanceSettings,
  normalizeAppearance,
  type AppearanceSnapshot,
} from "design-system/contracts/appearance";
import type { ConfigDatabase } from "../../storage/config/database.js";
import { invalid } from "../../shared/validation.js";

export class AppearanceSettingsService {
  constructor(
    private readonly database: ConfigDatabase,
    private readonly changed: (snapshot: AppearanceSnapshot) => void,
  ) {}

  read(): AppearanceSnapshot | null {
    const row = this.database.connection
      .prepare(
        "SELECT value_json, updated_at FROM user_preferences WHERE key = 'appearance'",
      )
      .get();
    if (!row) return null;
    const settings: unknown = JSON.parse(String(row.value_json));
    if (!isAppearanceSettings(settings)) throw new Error("外观配置格式无效");
    return {
      settings: normalizeAppearance(settings),
      updatedAt: Number(row.updated_at),
    };
  }

  save(input: unknown, ifAbsent: boolean): AppearanceSnapshot {
    if (!isAppearanceSettings(input)) invalid("外观参数无效");
    const settings = normalizeAppearance(input);
    // Import legacy client settings only if still absent. Make timestamps
    // strictly increasing even for two writes during the same millisecond.
    const row = this.database.connection
      .prepare(
        `INSERT INTO user_preferences (key, value_json, updated_at)
         VALUES ('appearance', ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           value_json = excluded.value_json,
           updated_at = MAX(excluded.updated_at, user_preferences.updated_at + 1)
         WHERE ? = 0 AND user_preferences.value_json <> excluded.value_json
         RETURNING updated_at`,
      )
      .get(JSON.stringify(settings), Date.now(), Number(ifAbsent));
    if (!row) return this.read()!;
    const snapshot = { settings, updatedAt: Number(row.updated_at) };
    this.changed(snapshot);
    return snapshot;
  }
}
