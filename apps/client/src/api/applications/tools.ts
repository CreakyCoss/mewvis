import type { ApplicationTool } from "@mewvis/plugin-sdk/tools";
import { listAgentRuntimeTools } from "@/api/agent-runtime";
import { getApplicationRuntime } from "@/api/applications";

export async function listApplicationTools(applicationId: string): Promise<ApplicationTool[]> {
  const [runtime, application] = await Promise.all([listAgentRuntimeTools(), getApplicationRuntime(applicationId)]);
  if (!application || application.error) throw new Error("应用工具加载失败，请重新启用应用后重试");
  const all = [
    ...runtime.tools.map((tool) => ({
      name: tool.name,
      label: tool.label,
      description: tool.description ?? "",
      source: "host" as const,
    })),
    ...application.tools.map((tool) => ({
      name: tool.name,
      label: tool.name,
      description: tool.description,
      source: "application" as const,
      risk: tool.risk,
    })),
  ];
  if (new Set(all.map((tool) => tool.name)).size !== all.length) throw new Error("应用工具不能与宿主工具重名");
  return all.map((tool) => ({ ...tool, enabled: true }));
}
