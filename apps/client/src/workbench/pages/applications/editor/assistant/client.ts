import { createApplicationChatClient, type ApplicationChatEvent } from "@mewvis/plugin-sdk/chat";
import { createApplicationDataClient } from "@mewvis/plugin-sdk/data";
import { applicationChatHost } from "@/workbench/shell/chat-service";
import { createBackendApplicationDataTransport } from "@/api/applications/data";
import { APPLICATION_ID, AUTHORING_TOOLS, type Diagnostic, type ProjectDetail } from "@/api/applications/projects";

export const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error));
type EditorContext = {
  currentFile: string;
  diagnostics: Diagnostic[];
  previewRevision?: number;
  runtimeError?: string;
};

export const projectContext = (project: ProjectDetail, editor?: EditorContext) =>
  JSON.stringify({
    projectId: project.id,
    workspaceId: project.id,
    name: project.name,
    description: project.description,
    revision: project.revision,
    sourceRoot: project.sourceRoot,
    entry: project.entry,
    template: project.template,
    permissions: project.manifest?.permissions,
    agentAccess: project.manifest?.agentAccess,
    changedFiles: project.changedFiles,
    customGuides: project.customGuides,
    editor,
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
        throw new Error("这段会话已不在当前应用的历史记录中。");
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
            id: "app-project-developer-v3",
            introduction:
              "告诉我你想做什么，我会帮你生成应用。你可以在应用预览中直接试用，继续描述需要调整的地方。满意后可以保存到应用库。",
            systemPrompt: "你是应用编辑器中的开发助手。遵循 app-project-authoring 规范，使用用户的语言交流。",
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
