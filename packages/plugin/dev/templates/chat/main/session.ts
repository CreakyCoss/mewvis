import { getApplicationChatClient } from "@mewvis/plugin-sdk/chat";
import { getApplicationDataClient } from "@mewvis/plugin-sdk/data";

const sceneId = "assistant";
export const conversations = async () => {
  const client = getApplicationChatClient();
  const workspaces = await getApplicationDataClient().workspaces.list();
  const workspaceId = workspaces.find((item) => item.isDefault)?.id;
  if (!workspaceId) throw new Error("未找到应用工作区。");

  const history = async () =>
    (await client.listSessions({ workspaceId }))
      .filter((item) => item.sceneId === sceneId)
      .sort((a, b) => b.updatedAt - a.updatedAt);

  const open = (chatId: string) => client.openSession({ workspaceId, chatId });
  const create = async () => {
    const session = await client.createSession({
      workspaceId,
      sceneId,
      profile: {
        id: "assistant-v1",
        systemPrompt: "你是一个简洁、友好的助手。请根据用户的需求回答问题。",
        allowedToolNames: [],
        skills: [],
      },
    });
    const saved = await session.flush();
    if (!saved.ok) throw new Error(saved.error);
    return session;
  };
  return { history, open, create };
};
