import type {
  ApplicationWorkspace,
  ApplicationWorkspaces,
} from "@mewvis/app-sdk/data";
import type { ApplicationFileClient } from "@mewvis/app-sdk/files";
import { editorRegistry } from "./editor/editors/registry";
import {
  readSceneFile,
  serializeSceneFile,
  type SceneFile,
} from "./editor/scene-file";

import { templates } from "./templates";

export const SCENE_FILENAME = "scene.json";

export interface OpenProject {
  workspace: ApplicationWorkspace;
  file: SceneFile;
  modifiedAt: number;
}

function scenePath(directory: string) {
  return `${directory.replace(/[\\/]+$/, "")}/${SCENE_FILENAME}`;
}

function projectPath(directory: string, name: string) {
  if (
    !name ||
    name.length > 60 ||
    /[\x00-\x1f\x7f/\\:*?"<>|]/.test(name) ||
    name.endsWith(".") ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)
  ) {
    throw new Error("请输入可作为文件夹名称的项目名称（1–60 个字符）。");
  }
  if (!/^(?:[\\/]|[a-z]:[\\/])/i.test(directory)) {
    throw new Error("请选择项目存放目录。");
  }
  return `${directory.replace(/[\\/]+$/, "")}/${name}`;
}

function decode(text: string): SceneFile {
  const result = readSceneFile(text, editorRegistry, "draft");
  if (!result.ok) throw new Error(`${result.message} (${result.path})`);
  return { editorId: result.editor.id, scene: result.scene };
}

function encode({ editorId, scene }: SceneFile) {
  return serializeSceneFile(editorId, scene) + "\n";
}

export function createProjectRepository(
  workspaces: ApplicationWorkspaces,
  files: Pick<ApplicationFileClient, "stat" | "readText" | "writeText">,
) {
  const pendingWorkspaces = new Map<string, ApplicationWorkspace>();

  async function open(id: string): Promise<OpenProject> {
    const workspace = await workspaces.get(id);
    const path = scenePath(workspace.path);
    const before = await files.stat(path);
    const text = await files.readText(path);
    const after = await files.stat(path);
    if (before.modifiedAt !== after.modifiedAt || before.size !== after.size)
      throw new Error("场景文件在打开时发生变化，请重试。");
    return { workspace, file: decode(text), modifiedAt: after.modifiedAt };
  }

  return {
    async list() {
      const projects: ApplicationWorkspace[] = [];
      for (const workspace of await workspaces.list()) {
        if (workspace.isDefault) continue;
        try {
          const file = await files.stat(scenePath(workspace.path));
          if (file.type === "file") projects.push(workspace);
        } catch (error) {
          if (
            !(error instanceof Error) ||
            !("code" in error) ||
            (error.code !== "FILE_NOT_FOUND" &&
              error.code !== "PERMISSION_DENIED")
          ) {
            throw error;
          }
        }
      }
      return projects.reverse();
    },

    selectDirectory: () => workspaces.selectDirectory(),

    async create(input: {
      name: string;
      directory: string;
      templateId?: string;
    }): Promise<OpenProject | null> {
      const name = input.name.trim();
      const path = projectPath(input.directory, name);
      const template = templates.find(({ id }) => id === input.templateId);
      if (input.templateId && !template) throw new Error("所选模板不可用。");

      const editor = editorRegistry.resolve(template?.editorId);
      const file = {
        editorId: editor.id,
        scene:
          template?.create(editor.config, name) ??
          editor.config.createScene(name),
      };
      const workspace =
        pendingWorkspaces.get(path) ??
        (await workspaces.create({ name, path, exclusive: true }));
      if (!workspace) return null;

      pendingWorkspaces.set(path, workspace);
      const filePath = scenePath(workspace.path);
      const text = encode(file);
      try {
        const info = await files.writeText(filePath, text);
        pendingWorkspaces.delete(path);
        return { workspace, file, modifiedAt: info.modifiedAt };
      } catch (error) {
        // The host may have committed the initial file before the response failed.
        const existing = await open(workspace.id).catch(() => undefined);
        if (existing && encode(existing.file) === text) {
          pendingWorkspaces.delete(path);
          return existing;
        }
        throw error;
      }
    },

    open,

    async save(project: OpenProject, file: SceneFile) {
      const text = encode(file);
      decode(text);
      const info = await files.writeText(
        scenePath(project.workspace.path),
        text,
        {
          overwrite: true,
          expectedModifiedAt: project.modifiedAt,
        },
      );
      return info.modifiedAt;
    },
  };
}
