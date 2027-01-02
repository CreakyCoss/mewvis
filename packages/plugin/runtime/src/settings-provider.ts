import { lstat, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { dump, JSON_SCHEMA, load } from "js-yaml";
import { withFileLock, writeFileAtomic } from "@mewvis/plugin-host/storage";
import type {
  MewvisSettingsDescriptor,
  MewvisSettingsRegistry,
  MewvisSettingsRegisterOptions,
  MewvisSettingsSection,
} from "@mewvis/plugin-sdk";
import { applicationDirectory } from "./application-paths.js";

type Section = Record<string, unknown>;
const isSection = (value: unknown): value is Section =>
  !!value && typeof value === "object" && !Array.isArray(value);

const checkPath = async (root: string, file: string) => {
  for (let path = file; ; path = dirname(path)) {
    try {
      const info = await lstat(path);
      if (
        path === file ? !info.isFile() || info.nlink > 1 : !info.isDirectory()
      )
        throw new Error(`应用配置路径不能重定向：${path}`);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
    if (path === root || path === dirname(path)) break;
  }
};

const readDocument = async (root: string, file: string): Promise<Section> => {
  await checkPath(root, file);
  try {
    const parsed =
      load(await readFile(file, "utf8"), { schema: JSON_SCHEMA }) ?? {};
    if (!isSection(parsed)) throw new Error(`应用设置格式无效：${file}`);
    return parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw error;
  }
};

// Each plugin owns one document. Reading defaults never creates a directory.
// Only the namespace being saved is changed, even when another host wrote first.
export const createPluginSettings = async (
  id: string,
  root?: string,
): Promise<MewvisSettingsRegistry> => {
  const file = root && join(applicationDirectory(root, id), "settings.yaml");
  let document = root && file ? await readDocument(root, file) : {};
  const sections = new Map<string, () => MewvisSettingsDescriptor>();
  return {
    describe: () => Array.from(sections.values(), (describe) => describe()),
    register<T extends object>(
      ns: string,
      schema: unknown,
      options: MewvisSettingsRegisterOptions<T> = {},
    ): MewvisSettingsSection<T> {
      if (
        !/^[a-z][a-z0-9-]*$/.test(ns) ||
        sections.has(ns) ||
        typeof schema !== "function"
      )
        throw new Error(`应用设置命名空间或定义无效：${ns}`);
      const base = structuredClone(options.base ?? {});
      const parse = (user: unknown): T => {
        if (user !== undefined && !isSection(user))
          throw new Error(`应用设置格式无效：${ns}`);
        const value = schema(structuredClone({ ...base, ...user }));
        options.validate?.(value);
        return value;
      };
      let current = parse(document[ns]);
      let revision = 0;
      const listeners = new Set<
        Parameters<MewvisSettingsSection<T>["watch"]>[0]
      >();
      sections.set(ns, () =>
        structuredClone({
          ns,
          revision,
          base,
          user: document[ns],
          value: current,
        }),
      );
      const save = async (input: Partial<T>, replace: boolean) => {
        const change = structuredClone(input);
        const commit = async () => {
          const latest =
            root && file ? await readDocument(root, file) : document;
          const user = latest[ns];
          if (user !== undefined && !isSection(user))
            throw new Error(`应用设置格式无效：${ns}`);
          const updated = replace ? change : { ...user, ...change };
          const next = parse(updated);
          const merged = { ...latest, [ns]: updated };
          if (file)
            await writeFileAtomic(
              file,
              dump(merged, { schema: JSON_SCHEMA, noRefs: true }),
            );
          const previous = current;
          document = merged;
          current = next;
          revision++;
          return { previous, next };
        };
        if (root && file) await checkPath(root, file);
        const { previous, next } = file
          ? await withFileLock(file, commit)
          : await commit();
        // A watcher can issue another update without holding the file lock.
        for (const notify of listeners)
          await notify(structuredClone(next), structuredClone(previous));
      };
      return {
        get: () => structuredClone(current),
        update: (patch) => save(patch, false),
        replace: (value) => save(value, true),
        watch(callback) {
          listeners.add(callback);
          return () => {
            listeners.delete(callback);
          };
        },
      };
    },
  };
};
