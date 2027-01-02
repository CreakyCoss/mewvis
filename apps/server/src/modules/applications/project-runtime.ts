import { join } from "node:path";
import {
  jsonOptional,
  jsonWrite,
} from "../../infrastructure/filesystem/json.js";
import { invalid, nonempty, type JsonObject } from "../../shared/validation.js";
import {
  assertApplicationPath,
  type PluginRegistry,
} from "../plugins/registry.js";
import type { PluginRuntime } from "../plugins/runtime.js";
import { systemBindings } from "../plugins/system.js";
const { id: projectServiceId, namespace: projectScope } =
  systemBindings.projectEditor;

// Only the trusted project's compiled snapshot can describe a sandbox. Neither the
// caller nor package.json chooses the host identity or a Node entry point.
export async function activateProject(
  input: JsonObject,
  packages: PluginRegistry,
  host: PluginRuntime,
  revoke: (id: string) => Promise<void>,
) {
  const workspaceId = nonempty(input.workspaceId, "workspaceId");
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(workspaceId))
    invalid("项目 ID 无效");
  const mode = input.mode;
  if (mode !== "draft" && mode !== "saved") invalid("项目运行模式无效");
  const provider = await packages.authorize(projectServiceId);
  if (provider.source !== "bundled") invalid("本地应用项目服务不可用");
  const result = await host.invoke("execute", {
    applicationId: projectServiceId,
    toolName: "app_project_read_build",
    arguments: { workspaceId, mode, metadataOnly: true },
  });
  const artifact = result.value?.artifact;
  if (
    !artifact ||
    artifact.projectId !== workspaceId ||
    artifact.sourceHash !== input.sourceHash ||
    artifact.id !== input.buildId
  )
    invalid("应用构建已变更，请更新预览或重新打开。");

  const manifest = artifact.manifest;
  const id =
    projectScope + (mode === "draft" ? "preview-" : "live-") + workspaceId;
  const { permissions, agentAccess } = manifest;
  const signature = JSON.stringify({
    permissions: [...permissions].sort(),
    agentAccess: agentAccess ?? null,
  });
  // Grants are kept by the host, outside the user-editable project. Preview and
  // live data have distinct namespaces. The same reviewed permissions apply to both.
  const path = join(packages.path, ".project-grants", workspaceId + ".json");
  await assertApplicationPath(packages.path, path);
  const grant = await jsonOptional(path);
  const reviewed =
    grant?.signature === signature || (!permissions.length && !agentAccess);
  if (!reviewed && input.approval !== signature) return { approval: signature };
  if (grant?.signature !== signature) await jsonWrite(path, { signature });

  const application = {
    id,
    source: "instance",
    name: manifest.displayName,
    description: manifest.description,
    version: manifest.version,
    enabled: true,
    defaultEnabled: false,
    permissions,
    agentAccess: agentAccess ?? null,
    tools: [],
    error: null,
    uiError: null,
    icon: null,
    cover: null,
    ui: {
      kind: "sandbox",
      title: manifest.ui.title ?? manifest.displayName,
      layout: manifest.ui.layout ?? "fullscreen",
      immersive: manifest.ui.immersive === true,
    },
  };
  const previous = packages.instances.get(id)?.plugin;
  if (previous && JSON.stringify(previous) === JSON.stringify(application))
    return { application };
  if (
    previous &&
    (JSON.stringify(previous.permissions) !== JSON.stringify(permissions) ||
      JSON.stringify(previous.agentAccess) !==
        JSON.stringify(application.agentAccess))
  ) {
    packages.instances.delete(id);
    await revoke(id);
  }
  packages.instances.register(provider.id, application);
  try {
    await host.invoke("instanceCatalog", {
      instances: [...packages.instances.values()],
    });
  } catch (error) {
    packages.instances.delete(id);
    throw error;
  }
  return { application };
}
