import { executeApplicationUiTool } from "./index";
import {
  APPLICATION_ID,
  type BuildArtifact,
  type BuildResult,
  type CreateProjectInput,
  type FolderChoice,
  type ImageKind,
  type ImagePresets,
  type ProjectImages,
  type ProjectDetail,
  type ProjectSummary,
  type SourceFile,
} from "../../../../applications/builtins/application-projects/main/contracts";

export * from "../../../../applications/builtins/application-projects/main/contracts";

const call = async <T>(name: string, args: Record<string, unknown> = {}): Promise<T> =>
  (await executeApplicationUiTool(APPLICATION_ID, name, args)).value as T;

export const api = {
  imagePresets: () => call<ImagePresets>("app_project_image_presets"),
  image: async (workspaceId: string, kind: ImageKind) =>
    (await call<{ src: string | null }>("app_project_read_image", { workspaceId, kind })).src,
  updateImages: (workspaceId: string, images: ProjectImages) =>
    call<ProjectImages>("app_project_update_images", { workspaceId, ...images }),
  list: () => call<{ projects: ProjectSummary[]; defaultDirectory: string }>("app_project_list"),
  inspectFolder: (path: string) => call<FolderChoice>("app_project_inspect_folder", { path }),
  create: async (input: CreateProjectInput) =>
    (await call<{ project: ProjectDetail }>("app_project_create", input)).project,
  open: async (folder: Extract<FolderChoice, { kind: "project" }>) =>
    (await call<{ project: ProjectDetail }>("app_project_open", { path: folder.path, id: folder.id })).project,
  project: async (workspaceId: string) =>
    (
      await call<{ project: ProjectDetail }>("app_project_read_project", {
        workspaceId,
      })
    ).project,
  file: async (workspaceId: string, path: string) =>
    (
      await call<{ file: SourceFile }>("app_project_read_file", {
        workspaceId,
        path,
      })
    ).file,
  write: async (workspaceId: string, path: string, content: string, baseRevision: number) =>
    (
      await call<{ project: ProjectDetail }>("app_project_write_file", {
        workspaceId,
        path,
        content,
        baseRevision,
      })
    ).project,
  deleteFile: async (workspaceId: string, path: string, baseRevision: number) =>
    (
      await call<{ project: ProjectDetail }>("app_project_delete_file", {
        workspaceId,
        path,
        baseRevision,
      })
    ).project,
  build: (workspaceId: string) => call<BuildResult>("app_project_build", { workspaceId }),
  artifact: async (workspaceId: string, mode: "draft" | "saved") =>
    (
      await call<{ artifact: BuildArtifact | null }>("app_project_read_build", {
        workspaceId,
        mode,
      })
    ).artifact,
  save: async (workspaceId: string) =>
    (
      await call<{ project: ProjectDetail }>("app_project_save_version", {
        workspaceId,
      })
    ).project,
  createVersion: async (workspaceId: string) =>
    (
      await call<{ project: ProjectDetail }>("app_project_create_version", {
        workspaceId,
      })
    ).project,
  restore: async (workspaceId: string, versionId: string, baseRevision: number) =>
    (
      await call<{ project: ProjectDetail }>("app_project_restore_version", {
        workspaceId,
        versionId,
        baseRevision,
      })
    ).project,
};
