import { createBoardModel } from "../../game-design/gameplays/board-economy";
import {
  defaultFramework,
  frameworkCreation,
} from "../../game-design/registry";
import {
  getApplicationDataClient,
  type ApplicationDataClient,
  type ApplicationStorageValue,
} from "@mewvis/app-sdk/data";
import {
  getApplicationFileClient,
  type ApplicationFileClient,
} from "@mewvis/app-sdk/files";
import { blankNarrative } from "../../game-design/gameplays/branching-story";
import { createBlankCardScoringModel } from "../../game-design/gameplays/card-scoring";
import {
  frameworkDefinition,
  frameworkForSimulator,
  isFramework,
  isGameType,
  playablePreset,
  type FrameworkId,
  type GameTypeId,
} from "../../game-design/registry";
import { createFrameworkModel } from "../../game-design/registry";
import { blankModel } from "../../game-design/gameplays/resource-development";
import {
  isSimulatorRef,
  type SimulatorRef,
} from "../../game-design/shared/contracts";
import { copy, uid } from "../../game-design/shared/utils";
import {
  exampleModel,
  exampleSimulator,
  isTemplateId,
  type TemplateId,
} from "../../game-design/registry";

import { identifier, object, projectDocument } from "./document";
import {
  IncompatibleDataError,
  verifySnapshot,
  type IncompatibleData,
} from "./incompatible";
import {
  emptyBrief,
  initialWorkspace,
  isTurnProject,
  type AnyProject,
  type DesignModel,
  type Project,
  type Workspace,
} from "./model";
import {
  projectDesignFile,
  projectMetadataFile,
  normalize,
  projectDirectory,
  projectFile,
} from "./paths";
import { designProjectDocuments, usesDesignFiles } from "./design-project";
import { readProjectFiles, type ProjectFileSnapshot } from "./project-files";
export const LIBRARY_KEY = "gameplay-lab:library:v2";
const json = (value: unknown) => {
  const text = JSON.stringify(value, null, 2) + "\n";
  if (new TextEncoder().encode(text).byteLength > 4 * 1024 * 1024)
    throw new Error(
      "策划文件超过 4 MiB，原文件已保留。请减少内容或命名版本数量。",
    );
  return text;
};
interface ProjectReference {
  id: string;
  workspaceId: string;
  name: string;
  path: string;
}
type Files = Pick<
  ApplicationFileClient,
  "mkdir" | "stat" | "readText" | "writeText" | "remove"
>;
export function createProjectRepository(
  data: ApplicationDataClient,
  files: Files,
) {
  let writes: Promise<unknown> = Promise.resolve();
  const cache = new Map<string, { id: string; files: ProjectFileSnapshot[] }>();
  const incompatibleProjects = new Map<
    string,
    {
      item: IncompatibleData;
      workspaceId: string;
      snapshots: ProjectFileSnapshot[];
    }
  >();
  const serialize = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = writes.catch(() => {}).then(operation);
    writes = result;
    return result;
  };
  async function references(): Promise<ProjectReference[]> {
    const value = await data.storage.getItem(LIBRARY_KEY);
    if (value === null) return [];
    if (
      !object(value) ||
      value.format !== "gameplay-library-v2" ||
      !Array.isArray(value.projects) ||
      value.projects.length > 20
    )
      throw new Error("项目列表格式不完整，原索引已保留。");
    const ids = new Set<string>(),
      workspaces = new Set<string>();
    for (const r of value.projects) {
      if (
        !object(r) ||
        !identifier(r.id) ||
        typeof r.workspaceId !== "string" ||
        !r.workspaceId ||
        typeof r.path !== "string" ||
        typeof r.name !== "string" ||
        ids.has(r.id) ||
        workspaces.has(r.workspaceId)
      )
        throw new Error("项目列表格式不完整，原索引已保留。");
      ids.add(r.id);
      workspaces.add(r.workspaceId);
    }
    return value.projects as unknown as ProjectReference[];
  }
  async function addReference(project: Project<DesignModel>) {
    const records = await references();
    if (
      records.some(
        (r) => r.id === project.id && r.workspaceId !== project.workspaceId,
      )
    )
      throw new Error("相同项目已登记在另一个目录，请先使用原项目目录。");
    const record: ProjectReference = {
      id: project.id,
      workspaceId: project.workspaceId,
      name: project.model.name,
      path: project.path,
    };
    const remaining = records.filter(
      (r) => r.id !== project.id && r.workspaceId !== project.workspaceId,
    );
    if (remaining.length >= 20) throw new Error("首版最多保存 20 个项目。");
    await data.storage.setItem(LIBRARY_KEY, {
      format: "gameplay-library-v2",
      projects: [...remaining, record],
    } as unknown as ApplicationStorageValue);
  }
  function projectFiles(project: AnyProject) {
    if (usesDesignFiles(project)) {
      const { metadata, design } = designProjectDocuments(project);
      return [
        { path: projectMetadataFile(project.path), text: json(metadata) },
        { path: projectDesignFile(project.path), text: json(design) },
      ];
    }
    return [
      { path: projectFile(project.path), text: json(projectDocument(project)) },
    ];
  }
  async function read(
    workspaceId: string,
    expectedId?: string,
  ): Promise<AnyProject> {
    const workspace = await data.workspaces.get(workspaceId);
    const snapshots: ProjectFileSnapshot[] = [];
    let project: AnyProject;
    try {
      project = await readProjectFiles(
        files,
        { workspaceId, path: workspace.path },
        snapshots,
      );
    } catch (error) {
      cache.delete(workspaceId);
      if (!snapshots.length) throw error;
      const item: IncompatibleData = {
        id: uid("incompatible"),
        name: workspace.name,
        path: normalize(workspace.path),
        reason: `项目文件或命名版本无法读取：${error instanceof Error ? error.message : String(error)}`,
        consequence: "将永久删除整个项目目录及其中的所有文件，并移除项目登记。",
      };
      incompatibleProjects.set(item.id, { item, workspaceId, snapshots });
      throw new IncompatibleDataError(item);
    }
    cache.set(workspaceId, { id: project.id, files: snapshots });
    if (expectedId && project.id !== expectedId)
      throw new Error("项目标识已变化，请从项目库重新打开。");
    return project;
  }
  async function save(project: AnyProject) {
    const documents = projectFiles(project);
    const previous = cache.get(project.workspaceId);
    if (previous && previous.id !== project.id)
      throw new Error("项目文件的标识已变化，请从项目库重新打开。");
    if (!previous) throw new Error("请先重新打开项目，再保存修改。");
    const changes = documents.flatMap(({ path, text }) => {
      const snapshot = previous.files.find((file) => file.path === path);
      if (!snapshot) throw new Error("项目文件结构已变化，请重新打开。");
      return snapshot.text === text ? [] : [{ snapshot, text }];
    });
    if (!changes.length) return;
    const workspace = await data.workspaces.get(project.workspaceId);
    if (normalize(workspace.path) !== project.path)
      throw new Error("项目目录已变化，请重新打开。");
    if (documents.length > 1) {
      for (const file of previous.files)
        await verifySnapshot(
          files,
          file.path,
          file,
          "项目文件已在外部修改，请重新读取后再保存。",
        );
    }
    for (const { snapshot, text } of changes) {
      const info = await files.writeText(snapshot.path, text, {
        overwrite: true,
        expectedModifiedAt: snapshot.modifiedAt,
      });
      Object.assign(snapshot, {
        text,
        modifiedAt: info.modifiedAt,
        size: info.size,
      });
    }
  }
  return {
    list(): Promise<Workspace<DesignModel>> {
      return serialize(async () => {
        const state = initialWorkspace<DesignModel>(),
          records = await references();
        for (const reference of records) {
          try {
            const project = await read(reference.workspaceId, reference.id);
            state.projects.push(project);
          } catch (error) {
            if (error instanceof IncompatibleDataError)
              state.incompatible.push({ ...error.item, name: reference.name });
            else
              state.errors.push(
                `${reference.name}（${reference.path}）：${error instanceof Error ? error.message : String(error)}`,
              );
          }
        }
        return state;
      });
    },
    deleteIncompatible(id: string) {
      return serialize(async () => {
        const candidate = incompatibleProjects.get(id);
        if (!candidate)
          throw new Error("待删除项目已变化，请重新加载后再次确认。");
        const workspace = await data.workspaces.get(candidate.workspaceId);
        if (normalize(workspace.path) !== candidate.item.path)
          throw new Error("项目目录已变化，请重新加载后再次确认。");
        const current: ProjectFileSnapshot[] = [];
        const repaired = await readProjectFiles(
          files,
          { workspaceId: workspace.id, path: workspace.path },
          current,
        ).then(
          () => true,
          () => false,
        );
        if (repaired || current.length !== candidate.snapshots.length)
          throw new Error("项目文件已在外部修改，请重新加载后再次确认。");
        for (const file of candidate.snapshots)
          await verifySnapshot(files, file.path, file);
        const remaining = (await references()).filter(
          (reference) => reference.workspaceId !== workspace.id,
        );
        await data.workspaces.remove({ id: workspace.id, deleteContent: true });
        await data.storage.setItem(LIBRARY_KEY, {
          format: "gameplay-library-v2",
          projects: remaining,
        } as unknown as ApplicationStorageValue);
        cache.delete(workspace.id);
        incompatibleProjects.delete(id);
      });
    },
    saveProject(project: AnyProject) {
      const snapshot = copy(project);
      return serialize(() => save(snapshot));
    },
    flush: () => writes,
    selectDirectory: () => data.workspaces.selectDirectory(),
    create(input: {
      name: string;
      parent: string;
      gameType?: GameTypeId;
      direction?: FrameworkId | null;
      source?: "blank" | "example";
      exampleId?: TemplateId;
      simulator?: SimulatorRef | null;
      presetId?: string;
    }): Promise<AnyProject | null> {
      return serialize(async () => {
        const records = await references();
        if (records.length >= 20) throw new Error("首版最多保存 20 个项目。");
        const name = input.name.trim();
        if (!name || name.length > 60)
          throw new Error("请输入 1–60 字的项目名称。");
        const source = input.source ?? (input.exampleId ? "example" : "blank");
        if (!["blank", "example"].includes(source))
          throw new Error("请选择从零开始或从示例创建。");
        if (source === "example" && !isTemplateId(input.exampleId))
          throw new Error("请选择示例方案。");
        if (
          input.simulator !== undefined &&
          input.simulator !== null &&
          !isSimulatorRef(input.simulator)
        )
          throw new Error("模拟器选择格式无效。");
        const example =
          source === "example" ? playablePreset(input.exampleId!) : undefined;
        const gameType =
          input.gameType ??
          frameworkDefinition(input.direction ?? example?.gameplayId)
            ?.gameType ??
          (input.simulator?.id === "card-combination" ? "card" : "systems");
        if (!isGameType(gameType)) throw new Error("请选择可用的游戏类型。");
        if (
          example &&
          frameworkDefinition(example.gameplayId)?.gameType !== gameType
        )
          throw new Error("示例与游戏类型不兼容。");
        const simulator =
          input.simulator === undefined
            ? source === "example"
              ? exampleSimulator(input.exampleId!)
              : input.direction
                ? (frameworkDefinition(input.direction)?.simulator ?? null)
                : gameType !== "systems"
                  ? defaultFramework(gameType).simulator
                  : null
            : input.simulator;
        const direction =
          input.direction === undefined
            ? frameworkForSimulator(simulator)
            : input.direction;
        const fixedFramework =
          gameType !== "systems" && direction !== "doudizhu"
            ? defaultFramework(gameType)
            : undefined;
        if (
          direction !== null &&
          (!isFramework(direction) ||
            frameworkDefinition(direction)?.gameType !== gameType)
        )
          throw new Error("玩法框架与游戏类型不兼容。");
        if (
          fixedFramework &&
          (direction !== fixedFramework.id ||
            simulator?.id !== fixedFramework.simulator.id ||
            simulator.version !== fixedFramework.simulator.version)
        )
          throw new Error(
            `项目需使用「${fixedFramework.name}」的内置规则版本。`,
          );
        if (
          source === "example" &&
          direction &&
          direction !==
            frameworkForSimulator(exampleSimulator(input.exampleId!))
        )
          throw new Error("示例与玩法框架不兼容。");
        if (
          input.presetId !== undefined &&
          (source !== "blank" ||
            !frameworkCreation(direction)?.presets.some(
              (preset) => preset.id === input.presetId,
            ))
        )
          throw new Error("预设不受支持或与玩法框架不兼容。");
        const model =
          source === "example"
            ? exampleModel(input.exampleId!)
            : direction
              ? createFrameworkModel(direction, name, input.presetId)
              : gameType === "board"
                ? createBoardModel(name)
                : gameType === "narrative"
                  ? blankNarrative(name)
                  : gameType === "card"
                    ? createBlankCardScoringModel(name)
                    : blankModel(name);
        const directory = projectDirectory(input.parent, name);
        const workspace = await data.workspaces.create({
          name,
          path: directory,
          exclusive: true,
        });
        if (!workspace) return null;
        model.id = uid("model");
        model.name = name;
        const project = {
          gameType,
          direction,
          id: uid("project"),
          workspaceId: workspace.id,
          path: normalize(workspace.path),
          exampleId: source === "example" ? input.exampleId! : null,
          simulator: copy(simulator),
          brief: emptyBrief(),
          createdAt: new Date().toISOString(),
          model,
          versions: [],
        } as AnyProject;
        try {
          const documents = projectFiles(project);
          if (!usesDesignFiles(project))
            await files.mkdir(`${project.path}/models`);
          const snapshots: ProjectFileSnapshot[] = [];
          for (const { path, text } of documents) {
            const info = await files.writeText(path, text);
            snapshots.push({
              path,
              text,
              modifiedAt: info.modifiedAt,
              size: info.size,
            });
          }
          cache.set(workspace.id, { id: project.id, files: snapshots });
        } catch (error) {
          await data.workspaces
            .remove({ id: workspace.id, deleteContent: true })
            .catch(() => {});
          throw error;
        }
        try {
          await addReference(project);
        } catch (error) {
          throw new Error(
            `项目文件已保存在 ${project.path}，但项目列表保存失败。请用“打开项目”重新加入。${String(error)}`,
          );
        }
        return project;
      });
    },
    open(path?: string): Promise<AnyProject | null> {
      return serialize(async () => {
        const workspace = await data.workspaces.create({
          name: "游戏沙盘项目",
          ...(path ? { path } : {}),
        });
        if (!workspace) return null;
        const project = await read(workspace.id);
        await addReference(project);
        return project;
      });
    },
    reload(project: Project<DesignModel>) {
      return serialize(async () => {
        const value = await read(project.workspaceId, project.id);
        if (value.id !== project.id)
          throw new Error("项目标识已变化，请从项目库重新打开。");
        if (
          value.model.format !== project.model.format ||
          value.gameType !== project.gameType
        ) {
          cache.delete(project.workspaceId);
          throw new Error("项目类型已变化，请从项目库重新打开。");
        }
        return value;
      });
    },
    reset(
      project: AnyProject,
      exampleId: TemplateId,
    ): Promise<{ project: Project; backup: string }> {
      const snapshot = copy(project);
      return serialize(async () => {
        if (!isTemplateId(exampleId)) throw new Error("请选择内置示例。");
        const model = exampleModel(exampleId);
        if (!isTurnProject(snapshot) || model.format !== snapshot.model.format)
          throw new Error(
            `${frameworkDefinition(snapshot.direction)?.name ?? "当前玩法"}不能应用其他玩法框架的示例，请另建项目。`,
          );
        await save(snapshot);
        // Back up the actual file after checking for external edits, before replacement.
        const actual = await read(snapshot.workspaceId, snapshot.id);
        const documents = projectFiles(actual);
        if (
          JSON.stringify(documents) !== JSON.stringify(projectFiles(snapshot))
        ) {
          cache.delete(snapshot.workspaceId);
          throw new Error(
            "项目文件已在外部修改，请重新读取后再切换模板或重置。",
          );
        }
        const backupRoot = `${snapshot.path}/backups`;
        const backupName = `${new Date().toISOString().replaceAll(":", "-")}-${uid("rules")}`;
        let backup: string;
        if (usesDesignFiles(actual)) {
          backup = `${backupRoot}/${backupName}`;
          await files.mkdir(backup);
          for (const { path, text } of documents)
            await files.writeText(
              backup + path.slice(snapshot.path.length),
              text,
            );
        } else {
          backup = `${backupRoot}/${backupName}.json`;
          await files.mkdir(backupRoot);
          await files.writeText(backup, documents[0].text);
        }
        model.id = snapshot.model.id;
        model.name = snapshot.model.name;
        const next = {
          ...snapshot,
          model,
          exampleId,
          gameType:
            exampleId === "combination"
              ? ("card" as const)
              : ("systems" as const),
          direction:
            exampleId === "combination"
              ? ("card-scoring" as const)
              : ("resource-development" as const),
          simulator: exampleSimulator(exampleId),
        };
        await save(next);
        return { project: next, backup };
      });
    },
  };
}
let currentRepository: ReturnType<typeof createProjectRepository> | undefined;
export function projectRepository() {
  return (currentRepository ??= createProjectRepository(
    getApplicationDataClient(),
    {
      mkdir: (...args) => getApplicationFileClient().mkdir(...args),
      remove: (...args) => getApplicationFileClient().remove(...args),
      stat: (...args) => getApplicationFileClient().stat(...args),
      readText: (...args) => getApplicationFileClient().readText(...args),
      writeText: (...args) => getApplicationFileClient().writeText(...args),
    },
  ));
}
