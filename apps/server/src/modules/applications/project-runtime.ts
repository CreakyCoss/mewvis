import { PRODUCT_NAMESPACE } from "@mewvis/product-config";
import { join } from "node:path";
import {
  jsonOptional,
  jsonWrite,
} from "../../infrastructure/filesystem/json.js";
import { invalid, nonempty, type JsonObject } from "../../shared/validation.js";
import {
  assertApplicationPath,
  projectServiceId,
  projectScope,
  type Packages,
} from "./packages.js";
import type { ApplicationHost } from "./host.js";

// Only the trusted project's compiled snapshot can describe a sandbox. Neither the
// caller nor package.json chooses the host identity or a Node entry point.
export async function activateProject(
  input: JsonObject,
  packages: Packages,
  host: ApplicationHost,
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
    source: "project",
    runtimeKind: PRODUCT_NAMESPACE,
    name: manifest.displayName,
    description: manifest.description,
    version: manifest.version,
    enabled: true,
    defaultEnabled: false,
    permissionStatus: "declared",
    permissions,
    agentAccess: agentAccess ?? null,
    tools: [],
    compatibility: [],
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
  const previous = packages.projects.get(id);
  if (previous && JSON.stringify(previous) === JSON.stringify(application))
    return { application };
  if (
    previous &&
    (JSON.stringify(previous.permissions) !== JSON.stringify(permissions) ||
      JSON.stringify(previous.agentAccess) !==
        JSON.stringify(application.agentAccess))
  ) {
    packages.projects.delete(id);
    await revoke(id);
  }
  packages.projects.set(id, application);
  try {
    await host.invoke("projectCatalog", {
      projects: [...packages.projects.values()],
    });
  } catch (error) {
    packages.projects.delete(id);
    throw error;
  }
  return { application };
}
