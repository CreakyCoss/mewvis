import { invalid, type JsonObject } from "../../shared/validation.js";
import type { PluginRegistry } from "../plugins/registry.js";
import type { PluginRuntime } from "../plugins/runtime.js";
import { projectProviderId } from "../plugins/system.js";

// The caller chooses a workspace, never a provider, tool name or package path.
export async function projectProvider(
  registry: PluginRegistry,
  runtime: PluginRuntime,
  workspaceId: string,
) {
  const id = projectProviderId();
  const owner = await registry.authorize(id);
  const tools = owner.projectBuilds;
  if (owner.source !== "bundled" || owner.id !== id || !tools)
    invalid("本地应用项目服务不可用");
  const run = async (toolName: string, args: JsonObject = {}) =>
    (
      await runtime.invoke("execute", {
        applicationId: owner.id,
        toolName,
        arguments: { workspaceId, ...args },
      })
    ).value;
  return {
    owner,
    read: (mode: "draft" | "saved", metadataOnly = false) =>
      run(tools.read, { mode, metadataOnly }),
    package: () => run(tools.package),
  };
}
