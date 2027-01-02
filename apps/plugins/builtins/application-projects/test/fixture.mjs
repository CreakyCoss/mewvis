import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  mkdir,
  mkdtemp,
  realpath,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, sep } from "node:path";
import { APP_DATA_DIR_NAME } from "@mewvis/product-config";
import application from "../dist/mewvis/index.js";

export async function fixture(t) {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "mewvis-projects-")),
  );
  t.after(() => rm(root, { recursive: true, force: true }));
  const tools = new Map();
  const skills = new Map();
  const records = new Map();
  const workspaces = {
    async list() {
      return [...records.values()];
    },
    async get(id) {
      const item = records.get(id);
      if (!item) throw new Error("未登记的工作区");
      return item;
    },
    async create({ name, path, exclusive }) {
      assert.ok(path.startsWith(root + sep) || path === root);
      if (exclusive) await mkdir(path);
      const folder = join(path, APP_DATA_DIR_NAME);
      await mkdir(folder, { recursive: true });
      const marker = join(folder, "workspace.json");
      let id;
      try {
        id = JSON.parse(await readFile(marker, "utf8")).id;
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        id = randomUUID();
        await writeFile(
          marker,
          JSON.stringify({
            version: 1,
            id,
            applications: ["@mewvis/application-projects"],
          }),
        );
      }
      const item = { id, name, path, isDefault: false };
      records.set(id, item);
      return item;
    },
    async remove({ id, deleteContent }) {
      assert.ok(!deleteContent);
      records.delete(id);
    },
  };
  application.apply({
    workspaces,
    tools: {
      register(tool) {
        tools.set(tool.name, tool);
      },
    },
    skills: {
      register(skill) {
        skills.set(skill.name, skill);
      },
    },
  });
  const run = (key, args = {}) => tools.get("app_project_" + key).execute(args);
  const inspect = (path) => run("inspect_folder", { path });
  const create = async (name, folder = undefined) =>
    (
      await run("create", {
        name,
        folder: folder ?? (await inspect(root)),
        description: "项目测试",
        icon: "note",
      })
    ).project;
  return { root, records, run, inspect, create, skills };
}
