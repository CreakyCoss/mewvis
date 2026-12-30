import { APP_DATA_DIR_NAME, APP_DISPLAY_NAME } from "@mewvis/product-config";
import { mkdir, readdir, realpath, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, sep } from "node:path";
import { randomUUID } from "node:crypto";
import type { ApplicationWorkspaces } from "@mewvis/app-sdk/data";
import {
  APPLICATION_ID,
  APP_ENTRY,
  MAIN_ENTRY,
  SOURCE_DIRECTORY,
  STYLE_ENTRY,
  validateFileName,
  type BuildArtifact,
  type BuildResult,
  type FileMap,
  type ProjectDetail,
  type ProjectSummary,
  type SavedVersion,
  type CreateProjectInput,
  type FolderChoice,
  type ImageKind,
  type ProjectImages,
  DEFAULT_PROJECT_IMAGES,
  projectNameError,
} from "../contracts.js";
import { compile, sourceHash } from "./compiler.js";
import { imagePaths, prepareImages, readImage, saveImages } from "./images.js";
import { applySource, readSource, validateFiles } from "./source.js";
import {
  isId,
  errorCode,
  directory,
  readJson,
  atomicJson,
  withDirectoryLock,
} from "./files.js";

interface ProjectMetadata extends ProjectImages {
  format: 2;
  id: string;
  name: string;
  description: string;
  revision: number;
  createdAt: number;
  updatedAt: number;
  sourceHash: string;
  draftBuildId: string | null;
  savedVersionId: string | null;
  versions: SavedVersion[];
}
interface ProjectRecord extends ProjectMetadata {
  files: FileMap;
}
interface SourceTransaction {
  format: 1;
  baseRevision: number;
  before: FileMap;
  after: FileMap;
  metadata: ProjectMetadata;
}
interface ArtifactRecord extends BuildArtifact {
  files: FileMap;
  sourceLayout: 2;
}
const text = (value: unknown, max: number, label: string) => {
  if (typeof value !== "string" || !value.trim() || value.trim().length > max)
    throw new Error(`${label}须为 1–${max} 个字符。`);
  return value.trim();
};
const projectFiles = (): FileMap => ({
  "package.json":
    JSON.stringify(
      {
        name: "local-app",
        version: "0.1.0",
        private: true,
        type: "module",
        dependencies: {
          react: "19.1.0",
          "react-dom": "19.1.0",
          "@mewvis/app-sdk": "0.1.0",
        },
        devDependencies: { typescript: "5.8.3" },
      },
      null,
      2,
    ) + "\n",
  "tsconfig.json":
    JSON.stringify(
      {
        compilerOptions: {
          target: "ES2022",
          lib: ["ES2022", "DOM", "DOM.Iterable"],
          module: "ESNext",
          moduleResolution: "Bundler",
          jsx: "react-jsx",
          strict: true,
          skipLibCheck: true,
          esModuleInterop: true,
          resolveJsonModule: true,
          noEmit: true,
        },
        include: ["src"],
      },
      null,
      2,
    ) + "\n",
  ".gitignore": "node_modules/\ndist/\n",
});
export const starterFiles = (name: string): FileMap => ({
  ...projectFiles(),
  [APP_ENTRY]: `export default function App() {\n  return <main className="app"><h1>{${JSON.stringify(name)}}</h1><p>从一个想法开始，告诉 AI 你想做什么。</p></main>;\n}\n`,
  [MAIN_ENTRY]: `import { createRoot } from "react-dom/client";\nimport App from "./App";\nimport "./styles.css";\ncreateRoot(document.getElementById("root")!).render(<App />);\n`,
  [STYLE_ENTRY]: `body { margin: 0; font-family: system-ui, sans-serif; background: var(--background); color: var(--foreground); }\n.app { max-width: 720px; margin: 0 auto; padding: 64px 32px; }\nh1 { font-size: 28px; }\np { color: var(--muted-foreground); line-height: 1.7; }\n`,
});
const metadata = ({
  files: _files,
  ...record
}: ProjectRecord): ProjectMetadata => record;

export function createProjectService(workspaces: ApplicationWorkspaces) {
  async function resolve(id: unknown) {
    if (!isId(id)) throw new Error("项目 ID 无效。");
    let path: string;
    try {
      path = (await workspaces.get(id)).path;
    } catch (error) {
      if (errorCode(error) !== "CAPABILITY_UNAVAILABLE") throw error;
      // Pi application workers authenticate the current workspace through the
      // existing membership marker, exactly as other builtin applications do.
      path = await realpath(process.cwd());
      const marker = await readJson<{ id: string; applications: string[] }>(
        join(path, APP_DATA_DIR_NAME, "workspace.json"),
        64 * 1024,
      );
      if (
        marker.id !== id ||
        !Array.isArray(marker.applications) ||
        !marker.applications.includes(APPLICATION_ID)
      )
        throw new Error("当前应用未登记在该工作区。");
    }
    const root = await realpath(path);
    const internal = join(root, ".workshop");
    await directory(internal);
    if (!(await realpath(internal)).startsWith(root + sep))
      throw new Error("项目目录不能越界。");
    return internal;
  }
  function validate(record: ProjectMetadata, id: string): ProjectMetadata {
    if (
      !record ||
      record.format !== 2 ||
      record.id !== id ||
      !Number.isSafeInteger(record.revision) ||
      record.revision < 0 ||
      !Number.isFinite(record.createdAt) ||
      !Number.isFinite(record.updatedAt) ||
      !Array.isArray(record.versions) ||
      record.versions.some((v) => !isId(v.id)) ||
      (record.savedVersionId !== null &&
        !record.versions.some((v) => v.id === record.savedVersionId)) ||
      (record.draftBuildId !== null && !isId(record.draftBuildId))
    )
      throw new Error("项目格式无效。");
    text(record.name, 80, "应用名称");
    if (
      typeof record.description !== "string" ||
      record.description.length > 500
    )
      throw new Error("项目说明无效。");
    if (
      typeof record.sourceHash !== "string" ||
      !/^[a-f0-9]{64}$/.test(record.sourceHash) ||
      Object.hasOwn(record, "files")
    )
      throw new Error("源码元数据无效。");
    return record;
  }
  const readMetadata = async (root: string, id: string) =>
    validate(
      await readJson<ProjectMetadata>(
        join(root, "project.json"),
        4 * 1024 * 1024,
      ),
      id,
    );
  const writeRecord = (root: string, record: ProjectRecord) =>
    atomicJson(join(root, "project.json"), metadata(record));
  async function recover(root: string, id: string) {
    let pending: SourceTransaction;
    try {
      pending = await readJson<SourceTransaction>(
        join(root, "source-transaction.json"),
        16 * 1024 * 1024,
      );
    } catch (error) {
      if (errorCode(error) === "ENOENT") return;
      throw error;
    }
    const next = validate(pending.metadata, id);
    validateFiles(pending.before);
    validateFiles(pending.after);
    const previous = await readMetadata(root, id);
    if (
      pending.format !== 1 ||
      !Number.isSafeInteger(pending.baseRevision) ||
      next.revision !== pending.baseRevision + 1 ||
      ![pending.baseRevision, next.revision].includes(previous.revision) ||
      next.sourceHash !== sourceHash(pending.after)
    )
      throw new Error("源码事务无效，已保留原项目数据。");
    await applySource(root, pending.before, pending.after);
    await atomicJson(join(root, "project.json"), next);
    await rm(join(root, "source-transaction.json"));
  }
  async function commitSource(
    root: string,
    before: FileMap,
    next: ProjectRecord,
  ) {
    validateFiles(next.files);
    if (sourceHash(next.files) !== next.sourceHash)
      throw new Error("源码事务校验失败。");
    await atomicJson(join(root, "source-transaction.json"), {
      format: 1,
      baseRevision: next.revision - 1,
      before,
      after: next.files,
      metadata: metadata(next),
    } satisfies SourceTransaction);
    await recover(root, next.id);
  }
  async function read(root: string, id: string): Promise<ProjectRecord> {
    await recover(root, id);
    const stored = await readMetadata(root, id);
    const files = await readSource(root);
    const hash = sourceHash(files);
    const record: ProjectRecord = { ...stored, files };
    if (hash !== stored.sourceHash) {
      record.sourceHash = hash;
      record.revision++;
      record.updatedAt = Date.now();
      record.draftBuildId = null;
      await writeRecord(root, record);
    }
    return record;
  }
  const summary = (
    record: ProjectMetadata,
  ): Omit<ProjectSummary, "directory"> => ({
    ...imagePaths(record),
    version: record.savedVersionId
      ? record.versions.length -
        record.versions.findIndex((v) => v.id === record.savedVersionId)
      : 0,
    id: record.id,
    name: record.name,
    description: record.description,
    revision: record.revision,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
    savedVersionId: record.savedVersionId,
  });
  async function savedFiles(
    root: string,
    record: ProjectRecord,
  ): Promise<FileMap> {
    return record.savedVersionId
      ? (await artifact(root, record, record.savedVersionId)).files
      : {};
  }
  async function detail(
    root: string,
    record: ProjectRecord,
  ): Promise<ProjectDetail> {
    const saved = await savedFiles(root, record);
    return {
      ...summary(record),
      sourceRoot: SOURCE_DIRECTORY,
      entry: MAIN_ENTRY,
      files: Object.keys(record.files).sort(),
      versions: record.versions,
      hasDraftBuild: !!record.draftBuildId,
      changedFiles: [
        ...new Set([...Object.keys(record.files), ...Object.keys(saved)]),
      ]
        .filter((path) => record.files[path] !== saved[path])
        .sort(),
    };
  }
  async function locked<T>(
    id: string,
    action: (root: string, record: ProjectRecord) => Promise<T>,
  ): Promise<T> {
    const root = await resolve(id);
    return withDirectoryLock(root, async () =>
      action(root, await read(root, id)),
    );
  }
  async function artifact(root: string, record: ProjectMetadata, id: string) {
    if (!isId(id)) throw new Error("版本 ID 无效。");
    await directory(join(root, "builds"));
    const value = await readJson<ArtifactRecord>(
      join(root, "builds", `${id}.json`),
      16 * 1024 * 1024,
    );
    if (
      value.sourceLayout !== 2 ||
      value.id !== id ||
      value.projectId !== record.id ||
      typeof value.script !== "string" ||
      typeof value.style !== "string" ||
      Buffer.byteLength(value.script) + Buffer.byteLength(value.style) >
        3 * 1024 * 1024
    )
      throw new Error("构建产物无效。");
    validateFiles(value.files);
    if (value.sourceHash !== sourceHash(value.files))
      throw new Error("构建源码校验失败。");
    return value;
  }
  const publicArtifact = ({
    files: _files,
    sourceLayout: _layout,
    ...value
  }: ArtifactRecord): BuildArtifact => value;
  function revision(record: ProjectRecord, expected: unknown) {
    if (expected !== record.revision)
      throw new Error("源码已被其他操作更新，请重新读取后再保存。");
  }

  const creating = new Set<string>();
  async function initialize(
    path: string,
    exclusive: boolean,
    { name, description }: CreateProjectInput,
    images: ReturnType<typeof prepareImages>,
  ) {
    const workspace = await workspaces.create({ name, path, exclusive });
    if (!workspace) throw new Error("已取消创建项目。");
    const root = join(workspace.path, ".workshop");
    let claimed = false;
    try {
      await mkdir(root);
      claimed = true;
      await mkdir(join(root, "builds"));
      // Never merge initial files into an existing source tree.
      await mkdir(join(workspace.path, SOURCE_DIRECTORY));
      const now = Date.now();
      const files = starterFiles(name);
      const record: ProjectRecord = {
        format: 2,
        id: workspace.id,
        name,
        description: description.trim(),
        revision: 0,
        createdAt: now,
        updatedAt: now,
        files,
        sourceHash: sourceHash(files),
        draftBuildId: null,
        savedVersionId: null,
        versions: [],
      };
      await applySource(root, {}, files);
      await saveImages(root, {}, images, async (refs) => {
        Object.assign(record, refs);
        await writeRecord(root, record);
      });
      return detail(root, record);
    } catch (error) {
      // Only detach the registration. A selected directory may belong to the user.
      if (claimed || exclusive || errorCode(error) !== "EEXIST")
        await workspaces.remove({ id: workspace.id });
      throw error;
    }
  }

  const defaultDirectory = join(homedir(), APP_DISPLAY_NAME, "Projects");
  async function inspectFolder(input: unknown): Promise<FolderChoice> {
    if (typeof input !== "string" || !isAbsolute(input) || input.includes("\0"))
      throw new Error("请重新选择项目文件夹。");
    await directory(input);
    const path = await realpath(input);
    const names = await readdir(path);
    if (!names.includes(".workshop"))
      return { kind: names.length ? "parent" : "empty", path };
    const root = join(path, ".workshop");
    await directory(root);
    await directory(join(path, APP_DATA_DIR_NAME));
    const marker = await readJson<{ id: string; version: number }>(
      join(path, APP_DATA_DIR_NAME, "workspace.json"),
      64 * 1024,
    );
    if (marker.version !== 1 || !isId(marker.id))
      throw new Error("项目工作区标识无效。");
    const project = await readMetadata(root, marker.id);
    await directory(join(path, SOURCE_DIRECTORY));
    return { kind: "project", name: project.name, path, id: project.id };
  }
  return {
    defaultDirectory,
    inspectFolder,
    async open(path: unknown, id: string) {
      const selected = await inspectFolder(path);
      if (selected.kind !== "project" || selected.id !== id)
        throw new Error("项目已变更，请重新选择文件夹。");
      const workspace = await workspaces.create({
        path: selected.path,
        name: selected.name,
      });
      if (!workspace) throw new Error("已取消打开项目。");
      if (workspace.id !== selected.id)
        throw new Error("项目工作区已变更，请重新选择文件夹。");
      return locked(id, detail);
    },
    async list() {
      const items: ProjectSummary[] = [];
      for (const workspace of await workspaces.list()) {
        if (workspace.isDefault) continue;
        try {
          // Listing the launcher must not rewrite drafts or compile projects.
          const root = await resolve(workspace.id);
          items.push({
            ...summary(await readMetadata(root, workspace.id)),
            directory: dirname(root),
          });
        } catch (error) {
          items.push({
            id: workspace.id,
            name: workspace.name,
            description: "",
            revision: 0,
            createdAt: 0,
            updatedAt: 0,
            directory: workspace.path,
            version: 0,
            savedVersionId: null,
            error:
              "项目不可用：" +
              (error instanceof Error ? error.message : String(error)),
          });
        }
      }
      return items.sort(
        (a, b) =>
          Number(!!a.error) - Number(!!b.error) || b.createdAt - a.createdAt,
      );
    },
    async create(input: CreateProjectInput) {
      const name = text(input.name, 32, "应用名称");
      const problem = projectNameError(name);
      if (problem) throw new Error(problem);
      const {
        description,
        folder,
        icon = DEFAULT_PROJECT_IMAGES.icon,
        cover = DEFAULT_PROJECT_IMAGES.cover,
      } = input;
      if (typeof description !== "string" || description.length > 140)
        throw new Error("应用描述最多 140 个字符。");
      const images = prepareImages({ icon, cover });
      let path: string;
      if (folder !== undefined) {
        const selected = await inspectFolder(folder?.path);
        if (
          selected.kind === "project" ||
          selected.kind !== folder.kind ||
          selected.path !== folder.path
        )
          throw new Error("文件夹内容已更改，请重新选择。");
        path =
          selected.kind === "empty" ? selected.path : join(selected.path, name);
      } else {
        await mkdir(defaultDirectory, { recursive: true });
        await directory(defaultDirectory);
        path = join(defaultDirectory, name);
      }
      const exclusive = folder?.kind !== "empty";
      if (exclusive) {
        try {
          await realpath(path);
          throw new Error("已有同名文件夹，请更名或直接选择该项目。");
        } catch (error) {
          if (errorCode(error) !== "ENOENT") throw error;
        }
      }
      // Two windows may confirm the same empty folder before the workspace marker exists.
      if (creating.has(path))
        throw new Error("正在此目录中创建项目，请稍后直接打开。");
      creating.add(path);
      try {
        return await initialize(path, exclusive, { name, description }, images);
      } finally {
        creating.delete(path);
      }
    },
    async image(id: string, kind: ImageKind) {
      if (kind !== "icon" && kind !== "cover")
        throw new Error("无效的图片类型。");
      const root = await resolve(id);
      const record = await readMetadata(root, id);
      return readImage(root, kind, record[kind]);
    },
    async updateImages(id: string, input: ProjectImages) {
      if (input.icon === undefined && input.cover === undefined)
        throw new Error("请选择要更换的图标或封面。");
      const root = await resolve(id);
      return withDirectoryLock(root, async () => {
        await recover(root, id);
        const record = await readMetadata(root, id);
        return saveImages(root, record, prepareImages(input), (refs) =>
          atomicJson(join(root, "project.json"), {
            ...record,
            ...refs,
            updatedAt: Date.now(),
          }),
        );
      });
    },
    async inspect(id: string) {
      return locked(id, async (root, record) => detail(root, record));
    },
    async readFile(id: string, name: unknown) {
      const path = validateFileName(name);
      return locked(id, async (root, record) => {
        if (!Object.hasOwn(record.files, path))
          throw new Error("源码文件不存在。");
        const saved = await savedFiles(root, record);
        return {
          path,
          content: record.files[path],
          revision: record.revision,
          savedContent: saved[path] ?? null,
        };
      });
    },
    async writeFile(
      id: string,
      name: unknown,
      content: unknown,
      expected: unknown,
    ) {
      const path = validateFileName(name);
      if (typeof content !== "string") throw new Error("源码须为文本。");
      return locked(id, async (root, record) => {
        revision(record, expected);
        const files = { ...record.files, [path]: content };
        validateFiles(files);
        const next = {
          ...record,
          files,
          sourceHash: sourceHash(files),
          revision: record.revision + 1,
          updatedAt: Date.now(),
          draftBuildId: null,
        };
        await commitSource(root, record.files, next);
        return detail(root, next);
      });
    },
    async deleteFile(id: string, name: unknown, expected: unknown) {
      const path = validateFileName(name);
      if ([MAIN_ENTRY, "package.json", "tsconfig.json"].includes(path))
        throw new Error("入口和项目配置文件不能删除。");
      return locked(id, async (root, record) => {
        revision(record, expected);
        if (!Object.hasOwn(record.files, path))
          throw new Error("源码文件不存在。");
        const files = { ...record.files };
        delete files[path];
        const next = {
          ...record,
          files,
          sourceHash: sourceHash(files),
          revision: record.revision + 1,
          updatedAt: Date.now(),
          draftBuildId: null,
        };
        await commitSource(root, record.files, next);
        return detail(root, next);
      });
    },
    async build(id: string): Promise<BuildResult> {
      return locked(id, async (root, record) => {
        const result = compile(record.files);
        if (result.diagnostics.length)
          return {
            ok: false,
            project: await detail(root, record),
            diagnostics: result.diagnostics,
          };
        const built: ArtifactRecord = {
          id: record.id,
          projectId: id,
          createdAt: Date.now(),
          sourceHash: sourceHash(record.files),
          sourceRevision: record.revision,
          files: record.files,
          sourceLayout: 2,
          script: result.script,
          style: result.style,
        };
        await directory(join(root, "builds"));
        await atomicJson(join(root, "builds", `${built.id}.json`), built);
        const next = { ...record, draftBuildId: built.id };
        await writeRecord(root, next);
        return {
          ok: true,
          project: await detail(root, next),
          artifact: publicArtifact(built),
          diagnostics: [],
        };
      });
    },
    async readArtifact(id: string, mode: "draft" | "saved") {
      if (mode === "saved") {
        // A broken draft must not prevent a published build from running.
        const root = await resolve(id);
        return withDirectoryLock(root, async () => {
          const record = await readMetadata(root, id);
          return record.savedVersionId
            ? publicArtifact(
                await artifact(root, record, record.savedVersionId),
              )
            : null;
        });
      }
      return locked(id, async (root, record) => {
        const target = record.draftBuildId;
        if (!target) return null;
        const value = await artifact(root, record, target);
        if (value.sourceHash !== record.sourceHash) return null;
        return publicArtifact(value);
      });
    },
    async saveVersion(id: string, createNew = false) {
      return locked(id, async (root, record) => {
        if (!record.draftBuildId)
          throw new Error("请先构建当前内容，再保存版本。");
        const built = await artifact(root, record, record.draftBuildId);
        if (built.sourceHash !== record.sourceHash)
          throw new Error("构建已过期，请重新构建当前源码。");
        const isNewVersion = createNew || !record.savedVersionId;
        if (isNewVersion && record.versions.length >= 100)
          throw new Error("最多保存 100 个版本。");
        const saved: ArtifactRecord = {
          ...built,
          id: isNewVersion ? randomUUID() : record.savedVersionId!,
          createdAt: Date.now(),
          sourceRevision: record.revision,
        };
        await atomicJson(join(root, "builds", `${saved.id}.json`), saved);
        const versions = isNewVersion
          ? [
              {
                id: saved.id,
                createdAt: saved.createdAt,
                sourceRevision: saved.sourceRevision,
              },
              ...record.versions,
            ]
          : record.versions.map((version) =>
              version.id === saved.id
                ? { ...version, sourceRevision: saved.sourceRevision }
                : version,
            );
        const next = {
          ...record,
          versions,
          savedVersionId: saved.id,
          updatedAt: saved.createdAt,
        };
        await writeRecord(root, next);
        return detail(root, next);
      });
    },
    async restore(id: string, versionId: string, expected: unknown) {
      return locked(id, async (root, record) => {
        revision(record, expected);
        if (!record.versions.some((v) => v.id === versionId))
          throw new Error("保存的版本不存在。");
        const built = await artifact(root, record, versionId);
        const files = built.files;
        const next = {
          ...record,
          files,
          sourceHash: sourceHash(files),
          revision: record.revision + 1,
          draftBuildId: null,
          savedVersionId: built.id,
          updatedAt: Date.now(),
        };
        await commitSource(root, record.files, next);
        const draft: ArtifactRecord = {
          ...built,
          id: record.id,
          sourceRevision: next.revision,
          createdAt: next.updatedAt,
        };
        await atomicJson(join(root, "builds", `${draft.id}.json`), draft);
        const ready = { ...next, draftBuildId: draft.id };
        await writeRecord(root, ready);
        return detail(root, ready);
      });
    },
  };
}
