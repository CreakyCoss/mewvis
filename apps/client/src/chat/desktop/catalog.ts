import { listPluginReferences } from "@/api/plugin-references";
import { listExtensionCommands } from "@/api/agent-runtime";
import { listPlugins } from "@/api/plugins";
import { getLlmModelOptions } from "@/api/llm";
import { getAgentSettings } from "@/api/agents";
import { getSkills } from "@/api/skills";
import { listKnowledgeDocuments, knowledgeDirectory, type Directory } from "@/knowledge/retrieval";
import type { AgentClient } from "@/agent-client/runtime";
import type { Skill } from "@/workbench/pages/skills/types";
import type { AgentDefinition } from "@/workbench/pages/agents/types";
import type { ChatCatalog, ChatContext, ChatMessage, ChatResources, TurnInput } from "../core";

export type ChatProfile = {
  id: string;
  systemPrompt(workspacePath: string): string;
  authorize?: () => Promise<void>;
  skills?: (Skill & { label?: string })[];
  skillGroup?: { label: string; description?: string };
  useKnowledge?: boolean;
  allowedToolNames?: string[];
  resolveToolNames?: () => string[];
  toolCatalog?: () => Promise<{ name: string; label: string; description?: string }[]>;
  initialMessages?: ChatMessage[];
  context?: (turn: TurnInput, signal: AbortSignal) => Promise<ChatContext>;
};
function knowledgeResources(directory?: Directory) {
  return {
    knowledgeCollections: directory?.targets.map((t) => t.option) ?? [],
    knowledgeNotice: directory ? directory.notice : "正在加载知识库…",
  };
}

export function createDesktopCatalog(
  client: AgentClient,
  readProfile: () => ChatProfile,
  target?: { workspacePath: string; chatId: string },
  workspaceChat = false,
) {
  let skills: Skill[] = [];
  let agents: AgentDefinition[] = [];
  let resources: ChatResources = {};
  let inFlight: Promise<ChatResources> | undefined;
  let loadingProfile: ChatProfile | undefined;
  let canShareRefresh = false;
  // Keep the targets of this page's selection private to the desktop adapter.
  let directory: Promise<Directory> | undefined;
  return {
    getDetails: () => ({ skills, agents, resources, directory }),
    async listKnowledgeDocuments(collectionId: string) {
      const profile = readProfile();
      if (profile.useKnowledge === false || !directory) throw new Error("当前会话未启用知识库");
      await profile.authorize?.();
      return listKnowledgeDocuments(collectionId, directory);
    },
    load({
      refresh = false,
      background = false,
      defer,
    }: Parameters<ChatCatalog["load"]>[0] = {}): Promise<ChatResources> {
      const profile = readProfile();
      if (inFlight)
        return loadingProfile === profile && (!refresh || canShareRefresh)
          ? inFlight
          : inFlight.then(
              () => this.load({ refresh, background }),
              () => this.load({ refresh, background }),
            );
      loadingProfile = profile;
      canShareRefresh = refresh && !background && !defer;
      inFlight = (async () => {
        const previous = directory;
        const loadKnowledge = async (): Promise<Directory> => {
          if (refresh && profile.authorize) {
            try {
              await profile.authorize();
            } catch {
              return { targets: [], notice: "应用的知识库授权已失效" };
            }
          }
          // Background model and tool updates must not reload the knowledge picker.
          if (background) return previous ?? { targets: [] };
          return knowledgeDirectory();
        };
        let ready: Directory | undefined;
        directory = profile.useKnowledge === false ? undefined : loadKnowledge();
        const loading = directory?.then((next) => {
          if (defer) ready = next;
          else canShareRefresh = false;
          return next;
        });
        const results = await Promise.allSettled([
          getLlmModelOptions({ refresh }),
          getAgentSettings(),
          profile.skills ? Promise.resolve({ skills: profile.skills, groups: [], defaultGroupId: "" }) : getSkills(),
          defer ? undefined : loading,
          Promise.all([client.capabilities.listAgentTools(), profile.toolCatalog?.()]).then(([tools, catalog]) =>
            catalog ? { ...tools, tools: catalog } : tools,
          ),
          target ? listExtensionCommands(target) : Promise.resolve([]),
          target ? listPlugins() : Promise.resolve([]),
          workspaceChat ? listPluginReferences() : Promise.resolve([]),
        ]);
        const errors: NonNullable<ChatResources["errors"]> = {};
        const value = <T>(key: keyof typeof errors, result: PromiseSettledResult<T>, fallback: T): T => {
          if (result.status === "fulfilled") return result.value;
          errors[key] =
            `${{ models: "模型", agents: "智能体", skillGroups: "技能", knowledgeCollections: "知识库", tools: "工具", commands: "插件命令", references: "插件引用" }[key]}加载失败，可重试`;
          return fallback;
        };
        const models = value("models", results[0], []);
        const agentSettings = value("agents", results[1], { agents: [] });
        const skillSettings = value("skillGroups", results[2], { skills: [], groups: [], defaultGroupId: "" });
        const options = ready ?? value("knowledgeCollections", results[3], undefined);
        const toolSettings = value("tools", results[4], { tools: [], defaultToolNames: [], permissionOptions: [] });
        const pluginNames = new Map(
          (results[6].status === "fulfilled" ? results[6].value : []).map(
            (extension) => [extension.moduleId, extension.name] as const,
          ),
        );
        const allowedTools = profile.resolveToolNames?.() ?? profile.allowedToolNames;
        agents = agentSettings.agents;
        skills = profile.skills ?? skillSettings.skills;
        const skillMap = new Map(
          skills.map((skill) => [
            skill.key,
            {
              key: skill.key,
              name: skill.name,
              label: profile.skills?.find((item) => item.key === skill.key)?.label ?? skill.name,
              description: skill.description ?? "",
            },
          ]),
        );
        const groups = profile.skills
          ? [
              {
                id: profile.id,
                name: profile.skillGroup?.label ?? "场景技能",
                description: profile.skillGroup?.description ?? "",
                skills: profile.skills,
                isDefault: true,
              },
            ]
          : skillSettings.groups.map((group) => ({ ...group, isDefault: group.id === skillSettings.defaultGroupId }));
        resources = {
          ...(loading ? knowledgeResources(options) : {}),
          agents: agentSettings.agents.map((agent) => ({
            value: agent.id,
            label: agent.name,
            description: agent.summary,
            category: agent.category,
            isDefault: false,
          })),
          references: value("references", results[7], []),
          commands: value("commands", results[5], [])
            .filter((command) => command.inputMode === "text")
            .map(({ id, label, description }) => ({
              id,
              label,
              description,
              pluginName: pluginNames.get(id.slice(0, id.lastIndexOf("/"))) ?? "未命名插件",
            })),
          permissionOptions: toolSettings.permissionOptions.map((option) => ({ ...option })),
          models: models.map((model, index) => ({
            value: model.id,
            label: `${model.provider.name}/${model.modelName}`,
            selectedLabel: model.modelName,
            thinking: model.thinking,
            capabilities: model.capabilities,
            mediaPurposes: model.mediaPurposes,
            description: `${model.provider.name} / ${model.modelName}${model.capabilities.input.includes("image") ? " · 图片输入" : ""}${model.capabilities.toolCalling ? "" : " · 不支持工具调用"}`,
            isDefault: index === 0,
          })),
          skillGroups: groups.map((group) => ({
            value: group.id,
            label: group.name,
            description: group.description ?? "",
            isDefault: group.isDefault,
            skills: group.skills.flatMap((skill) => {
              const found = skillMap.get(skill.key);
              return found ? [found] : [];
            }),
          })),
          tools: toolSettings.tools
            .filter((tool) => !allowedTools || allowedTools.includes(tool.name))
            .map((tool) => ({
              value: tool.name,
              label: tool.label,
              description: tool.description ?? "",
              isDefault: allowedTools ? true : toolSettings.defaultToolNames.includes(tool.name),
            })),
          errors,
        };
        if (loading && defer && !options) {
          const initial = resources;
          defer(
            loading.then((result) => {
              if (resources === initial) resources = { ...initial, ...knowledgeResources(result) };
              return resources;
            }),
          );
        }
        return resources;
      })().finally(() => {
        inFlight = undefined;
      });
      return inFlight;
    },
  };
}
