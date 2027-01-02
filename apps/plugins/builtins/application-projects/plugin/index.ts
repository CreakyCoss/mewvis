import {
  defineApplication,
  defineTool,
  type MewvisToolRisk,
  type MewvisToolScope,
} from "@mewvis/plugin-sdk";
import { createProjectService } from "../main/server/projects.js";
import { authoringSkill, lookupReference } from "../main/server/authoring.js";
import { imagePresets } from "../main/server/images.js";
import {
  APPLICATION_ID,
  projectTemplates,
  PROJECT_IMAGE_LIMITS,
} from "../main/contracts.js";
export default defineApplication({
  name: APPLICATION_ID,
  inject: ["tools", "skills", "workspaces"],
  apply(ctx) {
    if (!ctx.workspaces) throw new Error("应用项目需要工作区服务。");
    const projects = createProjectService(ctx.workspaces);
    const string = { type: "string" };
    const id = { ...string, pattern: "^[a-fA-F0-9-]{36}$" };
    const baseRevision = { type: "integer", minimum: 0 };
    const image = (limit: number) => ({
      ...string,
      maxLength: Math.ceil(limit / 3) * 4 + 32,
    });
    const images = {
      icon: image(PROJECT_IMAGE_LIMITS.icon),
      cover: image(PROJECT_IMAGE_LIMITS.cover),
    };
    function register(
      name: string,
      description: string,
      risk: MewvisToolRisk,
      properties: Record<string, unknown>,
      required: string[],
      execute: (args: Record<string, any>) => Promise<unknown>,
      scope: MewvisToolScope = "workspace",
    ) {
      ctx.tools.register(
        defineTool({
          name,
          description,
          risk,
          scope,
          parameters: {
            type: "object",
            properties,
            required,
            additionalProperties: false,
          },
          output: {
            schema: { type: "object" },
            render: (_args: unknown, value: unknown) => [
              {
                type: "text",
                text:
                  name === "app_project_read_build" ||
                  name === "app_project_package"
                    ? "已读取应用构建。"
                    : name === "app_project_read_image" ||
                        name === "app_project_image_presets"
                      ? "已读取应用图片。"
                      : JSON.stringify(value),
              },
            ],
          },
          async execute(input: unknown) {
            if (
              !input ||
              typeof input !== "object" ||
              Array.isArray(input) ||
              Object.keys(input).some(
                (key) => !Object.hasOwn(properties, key),
              ) ||
              required.some((key) => !Object.hasOwn(input, key))
            )
              throw new Error("工具参数无效。");
            return execute(input as Record<string, any>);
          },
        }),
      );
    }

    register(
      "app_project_list",
      "列出我的应用及默认项目目录。",
      "low",
      {},
      [],
      async () => ({
        projects: await projects.list(),
        defaultDirectory: projects.defaultDirectory,
      }),
    );
    register(
      "app_project_inspect_folder",
      "识别用户选择的本地文件夹，不创建文件。",
      "low",
      { path: string },
      ["path"],
      (args) => projects.inspectFolder(args.path),
    );
    register(
      "app_project_open",
      "打开用户选择的已有应用项目。",
      "medium",
      { path: string, id },
      ["path"],
      async (args) => ({ project: await projects.open(args.path, args.id) }),
    );
    register(
      "app_project_create",
      "在用户选择的目录中新建应用。",
      "medium",
      {
        name: { ...string, minLength: 1, maxLength: 32 },
        description: { ...string, maxLength: 140 },
        template: { ...string, enum: [...projectTemplates] },
        ...images,
        folder: {
          type: "object",
          properties: {
            kind: { ...string, enum: ["empty", "parent"] },
            path: string,
          },
          required: ["path", "kind"],
          additionalProperties: false,
        },
      },
      ["name", "description"],
      async ({ name, description, template, icon, cover, folder }) => ({
        project: await projects.create({
          name,
          description,
          template,
          icon,
          cover,
          folder,
        }),
      }),
    );
    register(
      "app_project_image_presets",
      "读取创建应用时可选的图标和封面。",
      "low",
      {},
      [],
      async () => imagePresets,
    );
    register(
      "app_project_read_image",
      "读取项目自己的图标或封面。",
      "low",
      { workspaceId: id, kind: { ...string, enum: ["icon", "cover"] } },
      ["workspaceId", "kind"],
      async ({ workspaceId, kind }) => ({
        src: await projects.image(workspaceId, kind),
      }),
    );
    register(
      "app_project_update_images",
      "更换项目图标或封面，保留源码和版本。",
      "medium",
      { workspaceId: id, ...images },
      ["workspaceId"],
      ({ workspaceId, icon, cover }) =>
        projects.updateImages(workspaceId, { icon, cover }),
    );
    register(
      "app_project_read_project",
      "读取项目名称、源码文件列表、当前 revision 和保存版本；修改前先读取 revision。",
      "low",
      { workspaceId: id },
      ["workspaceId"],
      async (args) => ({ project: await projects.inspect(args.workspaceId) }),
    );
    register(
      "app_project_read_file",
      "读取当前应用的源码文件和 revision。path 相对于项目根目录，例如 main/App.tsx 或 plugin.config.ts。",
      "low",
      { workspaceId: id, path: string },
      ["workspaceId", "path"],
      async (args) => ({
        file: await projects.readFile(args.workspaceId, args.path),
      }),
    );
    register(
      "app_project_reference",
      "按需查阅当前可用的设计系统组件说明与代码示例，或按模块名读取 SDK 类型声明。component 例如 表格、Button，sdk 例如 data、chat、chat/react，空字符串列出模块。",
      "low",
      {
        topic: { ...string, enum: ["sdk", "component"] },
        query: { ...string, maxLength: 120 },
      },
      ["topic", "query"],
      async ({ topic, query }) => lookupReference(topic, query),
      "global",
    );
    register(
      "app_project_search",
      "在当前项目的源码中按字面查找文本，返回位置和行内容。",
      "low",
      { workspaceId: id, query: { ...string, minLength: 1, maxLength: 120 } },
      ["workspaceId", "query"],
      async ({ workspaceId, query }) => projects.search(workspaceId, query),
    );
    register(
      "app_project_edit_file",
      "仅替换唯一匹配的一处源代码。使用读取时的 baseRevision，若有冲突请重新读取。",
      "medium",
      {
        workspaceId: id,
        path: string,
        before: { ...string, minLength: 1, maxLength: 131072 },
        after: { ...string, maxLength: 131072 },
        baseRevision,
      },
      ["workspaceId", "path", "before", "after", "baseRevision"],
      async ({ workspaceId, path, before, after, baseRevision }) => {
        const file = await projects.readFile(workspaceId, path);
        if (file.revision !== baseRevision)
          throw new Error("源码已更新，请重新读取。");
        if (
          typeof before !== "string" ||
          !before ||
          typeof after !== "string" ||
          !file.content.includes(before) ||
          file.content.indexOf(before) !== file.content.lastIndexOf(before)
        )
          throw new Error("请提供只匹配一次的原文，包含必要的上下文。");
        const content = file.content.replace(before, () => after);
        return {
          project: await projects.writeFile(
            workspaceId,
            path,
            content,
            baseRevision,
          ),
        };
      },
    );
    register(
      "app_project_write_file",
      "创建或完整替换 main/、plugin/、test/ 内的源码或根目录的配置文件。不能访问项目元数据或聊天目录。baseRevision 必须等于最新 revision，冲突后重新读取。",
      "medium",
      {
        workspaceId: id,
        path: string,
        content: { ...string, maxLength: 131072 },
        baseRevision,
      },
      ["workspaceId", "path", "content", "baseRevision"],
      async (args) => ({
        project: await projects.writeFile(
          args.workspaceId,
          args.path,
          args.content,
          args.baseRevision,
        ),
      }),
    );
    register(
      "app_project_delete_file",
      "删除项目内一个源码文件；不能删除页面入口或必要的项目配置。",
      "medium",
      { workspaceId: id, path: string, baseRevision },
      ["workspaceId", "path", "baseRevision"],
      async (args) => ({
        project: await projects.deleteFile(
          args.workspaceId,
          args.path,
          args.baseRevision,
        ),
      }),
    );
    register(
      "app_project_build",
      "编译当前内容，返回错误位置并生成浏览器预览产物。不会在 Node 中执行源码，不自动保存运行版本。",
      "medium",
      { workspaceId: id },
      ["workspaceId"],
      async (args) => {
        const result = await projects.build(args.workspaceId);
        return {
          ok: result.ok,
          project: result.project,
          diagnostics: result.diagnostics,
          artifactId: result.artifact?.id ?? null,
        };
      },
    );
    register(
      "app_project_package",
      "仅从已保存版本生成待审核的插件包，不执行插件代码。",
      "low",
      { workspaceId: id },
      ["workspaceId"],
      (args) => projects.pluginPackage(args.workspaceId),
    );
    register(
      "app_project_read_build",
      "读取当前内容或已保存版本的浏览器构建产物，仅用于宿主界面挂载。",
      "low",
      {
        workspaceId: id,
        mode: { type: "string", enum: ["draft", "saved"] },
        metadataOnly: { type: "boolean" },
      },
      ["workspaceId", "mode"],
      async (args) => {
        if (args.mode !== "draft" && args.mode !== "saved")
          throw new Error("构建模式无效。");
        const artifact = await projects.readArtifact(
          args.workspaceId,
          args.mode,
        );
        if (artifact && args.metadataOnly) {
          const { script, style, ...meta } = artifact;
          return { artifact: meta };
        }
        return { artifact };
      },
    );
    register(
      "app_project_save_version",
      "将已成功构建且未过期的当前内容覆盖保存到当前版本；首次保存创建第一个版本。",
      "medium",
      { workspaceId: id },
      ["workspaceId"],
      async (args) => ({
        project: await projects.saveVersion(args.workspaceId),
      }),
    );
    register(
      "app_project_create_version",
      "将已成功构建且未过期的当前内容保存为新的独立版本，保留已有版本并切换到新版本。仅由用户明确创建。",
      "medium",
      { workspaceId: id },
      ["workspaceId"],
      async (args) => ({
        project: await projects.saveVersion(args.workspaceId, true),
      }),
    );
    register(
      "app_project_restore_version",
      "恢复指定已保存版本，同时替换当前内容的源码。",
      "medium",
      { workspaceId: id, versionId: id, baseRevision },
      ["workspaceId", "versionId", "baseRevision"],
      async (args) => ({
        project: await projects.restore(
          args.workspaceId,
          args.versionId,
          args.baseRevision,
        ),
      }),
    );
    ctx.skills.register(authoringSkill);
  },
});
