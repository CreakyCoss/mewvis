import {
  defineApplication,
  defineTool,
  type MewvisToolRisk,
} from "@mewvis/app-sdk";
import { createProjectService } from "./projects.js";
import { imagePresets } from "./images.js";
import {
  APPLICATION_ID,
  AUTHORING_TOOLS,
  PROJECT_IMAGE_LIMITS,
} from "../contracts.js";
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
    ) {
      ctx.tools.register(
        defineTool({
          name,
          description,
          risk,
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
                  name === "app_project_read_image" ||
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
      ["path", "id"],
      async (args) => ({ project: await projects.open(args.path, args.id) }),
    );
    register(
      "app_project_create",
      "在用户选择的目录中新建应用。",
      "medium",
      {
        name: { ...string, minLength: 1, maxLength: 32 },
        description: { ...string, maxLength: 140 },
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
      async ({ name, description, icon, cover, folder }) => ({
        project: await projects.create({
          name,
          description,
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
      "读取 source 内一个文件的完整内容与 revision。path 相对于 source，例如 src/App.tsx 或 package.json。",
      "low",
      { workspaceId: id, path: string },
      ["workspaceId", "path"],
      async (args) => ({
        file: await projects.readFile(args.workspaceId, args.path),
      }),
    );
    register(
      "app_project_write_file",
      "创建或完整替换 source 内的 JS/TS/CSS/JSON 或文本文件。path 相对于 source，不含 source/ 前缀；不能访问项目元数据或聊天目录。baseRevision 必须等于最新 revision，冲突后重新读取。",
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
      "删除项目内一个源码文件；不能删除 src/main.tsx、package.json 或 tsconfig.json。",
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
      "app_project_read_build",
      "读取当前内容或已保存版本的浏览器构建产物，仅用于宿主界面挂载。",
      "low",
      { workspaceId: id, mode: { type: "string", enum: ["draft", "saved"] } },
      ["workspaceId", "mode"],
      async (args) => {
        if (args.mode !== "draft" && args.mode !== "saved")
          throw new Error("构建模式无效。");
        return {
          artifact: await projects.readArtifact(args.workspaceId, args.mode),
        };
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
    ctx.skills.register({
      name: "app-project-authoring",
      source: "bundled",
      description:
        "在应用编辑器中开发 React 小应用，读写源码、编译和修复预览。",
      content: `先用 app_project_read_project 读取当前项目的 revision 与文件列表，再用 app_project_read_file 读取需要修改的源码。每次 app_project_write_file 或 app_project_delete_file 使用最新 baseRevision；使用返回的 revision 继续下一次修改。最后调用 app_project_build，若有 diagnostics 则修复并再次构建。所有源码工具路径相对于 source/，例如 src/App.tsx；入口为 src/main.tsx。package.json 和 tsconfig.json 属于应用源码，但不会执行包脚本或编译插件。禁止访问 .workshop 或宿主聊天目录。支持 React、react/jsx-runtime、react-dom/client、@mewvis/app-sdk/views，以及项目内 JS/TS/TSX/CSS/JSON。样式中的 @import 和 url() 不支持；不要安装依赖、运行命令、访问网络或修改宿主。通过 getApplicationViewClient().request('state.read', {key:'state'}) 和 request('state.write', {key:'state',value:JSON值}) 保存小应用状态。主题使用 var(--background)、var(--foreground)、var(--primary) 等公共令牌。只开发当前项目，生成代码只在浏览器沙箱运行。保存运行版本由用户点击「保存版本」完成。可用工具：${AUTHORING_TOOLS.join("、")}。`,
    });
  },
});
