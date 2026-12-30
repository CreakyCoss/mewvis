import { createApplicationChatClient, type ApplicationChatEvent } from "@mewvis/app-sdk/chat";
import { createApplicationDataClient } from "@mewvis/app-sdk/data";
import { applicationChatHost } from "@/workbench/shell/chat-service";
import { createBackendApplicationDataTransport } from "@/api/applications/data";
import { APPLICATION_ID, AUTHORING_TOOLS, type ProjectDetail } from "@/api/applications/projects";

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
export const projectContext = (project: ProjectDetail) =>
  JSON.stringify({
    projectId: project.id,
    workspaceId: project.id,
    name: project.name,
    description: project.description,
    revision: project.revision,
    sourceRoot: project.sourceRoot,
    entry: project.entry,
    pathConvention:
      "源码工具的 path 相对于 source/，例如 src/App.tsx；不包含 source/ 前缀，不访问 .workshop 或宿主会话目录。",
    files: project.files,
  });

export type DeveloperSessionOptions = { fresh?: boolean; chatId?: string };
export type ProjectAssistant = ReturnType<typeof createProjectAssistant>;

export const createProjectAssistant = (projectId: string) => {
  const listeners = new Set<(event: ApplicationChatEvent) => void>();
  const host = applicationChatHost.connect(APPLICATION_ID, AUTHORING_TOOLS, (event) =>
    listeners.forEach((listener) => listener(event)),
  );
  const client = createApplicationChatClient({
    request: (input) => host.request(input),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
  const data = createBackendApplicationDataTransport(APPLICATION_ID);
  const { storage } = createApplicationDataClient(data);
  const key = "app-project:chat:" + projectId;
  const listSessions = async () =>
    (await client.listSessions({ workspaceId: projectId }))
      .filter((chat) => chat.sceneId === "app-project-developer")
      .sort((a, b) => b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
  const open = async (project: ProjectDetail, options: DeveloperSessionOptions = {}) => {
    if (project.id !== projectId) throw new Error("请重新打开当前项目。");
    let chatId = options.chatId;
    if (!options.fresh) {
      const chats = await listSessions();
      if (chatId && !chats.some((chat) => chat.chatId === chatId))
        throw new Error("这段会话已不在当前小应用的历史记录中。");
      if (!chatId) {
        const selected = await storage.getItem<string>(key);
        chatId = chats.find((chat) => chat.chatId === selected)?.chatId ?? chats[0]?.chatId;
      }
    }
    const session = chatId
      ? await client.openSession({
          workspaceId: project.id,
          chatId,
        })
      : // Invoked only by the user's explicit create/open-editor action.
        await client.createSession({
          workspaceId: project.id,
          sceneId: "app-project-developer",
          profile: {
            id: "app-project-developer-v2",
            introduction:
              "告诉我你想做什么，我会帮你生成应用。你可以在应用预览中直接试用，继续描述需要调整的地方。满意后可以保存到应用库。",
            systemPrompt: `你是应用编辑器的 AI 助手。用用户能理解的语言确认需求和说明结果，围绕生成应用、直接试用和继续调整交流，不主动输出源码或开发步骤。只开发当前项目中的浏览器小应用。先调用 app_project_read_project 与 app_project_read_file，使用返回的最新 revision 作为写入的 baseRevision；每次写入后用返回的新 revision 继续。完成后调用 app_project_build，根据 diagnostics 修复。所有源码工具路径都相对于 source/，例如 src/App.tsx；入口为 src/main.tsx，package.json 和 tsconfig.json 也是源码文件。禁止访问 .workshop 和宿主会话目录。支持 React、react/jsx-runtime、react-dom/client、@mewvis/app-sdk/views 和项目内 JS/TS/TSX/CSS/JSON；不支持安装依赖、命令、外部资源或网络。小应用可通过 getApplicationViewClient().request('state.read',{key:'state'})、request('state.write',{key:'state',value:JSON值}) 保存状态。状态接口是异步的。使用公共 CSS 主题令牌。不要执行生成代码，不要修改宿主，不自动保存运行版本。用户的需求可能是任意浏览器工具，请根据当前需求设计。`,
            context: { requestContext: projectContext(project) },
            allowedToolNames: AUTHORING_TOOLS,
            skills: [],
          },
        });
    const saved = await session.flush();
    if (!saved.ok) throw new Error(saved.error);
    await storage.setItem(key, session.identity.id);
    return session;
  };
  return {
    open,
    listSessions,
    dispose() {
      client.dispose();
      host.dispose();
      listeners.clear();
      data.dispose();
    },
  };
};
