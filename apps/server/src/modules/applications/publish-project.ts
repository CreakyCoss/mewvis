import { mkdir, mkdtemp, writeFile, rm } from "node:fs/promises";
import { join, dirname } from "node:path";
import { tmpdir } from "node:os";
import type { PluginRuntime } from "../plugins/runtime.js";
import type { PluginRegistry } from "../plugins/registry.js";
import { systemBindings } from "../plugins/system.js";
import { descriptor } from "../plugins/manifest.js";
import {
  invalid,
  nonempty,
  object,
  onlyKeys,
  type JsonObject,
} from "../../shared/validation.js";

// Only the bundled editor can supply bytes. Both review and publish rebuild the
// saved snapshot. The client can name a workspace and confirm a digest, never
// choose a source path, a native entry or an arbitrary package to replace.
export async function projectPackage(
  input: JsonObject,
  registry: PluginRegistry,
  runtime: PluginRuntime,
  publish?: (id: string) => Promise<void>,
) {
  onlyKeys(input, publish ? ["workspaceId", "review"] : ["workspaceId"]);
  const workspaceId = nonempty(input.workspaceId, "workspaceId");
  const owner = await registry.authorize(systemBindings.projectEditor.id);
  if (owner.source !== "bundled") invalid("项目编辑器不可用");
  const run = async (toolName: string, args: JsonObject = {}) =>
    (
      await runtime.invoke("execute", {
        applicationId: owner.id,
        toolName,
        arguments: { workspaceId, ...args },
      })
    ).value;
  const { buildId, sourceHash, files } = await run("app_project_package");
  const { artifact } = await run("app_project_read_build", { mode: "saved" });
  if (
    !artifact ||
    artifact.projectId !== workspaceId ||
    buildId !== artifact.id ||
    sourceHash !== artifact.sourceHash
  )
    invalid("保存版本已更改，请重新确认");
  const dir = await mkdtemp(join(tmpdir(), "mewvis-publish-"));
  try {
    for (const [name, code] of Object.entries(object(files))) {
      if (
        typeof code !== "string" ||
        !/^(?:package\.json|(?:index|sdk)\.js|(?:plugin|main\/server)\/(?:[\w-]+\/)*[\w-][\w.-]*\.js)$/.test(
          name,
        )
      )
        invalid("插件输出路径无效");
      const dest = join(dir, name);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, code, { flag: "wx" });
    }
    if (!artifact.manifest.headless) {
      await writeFile(join(dir, "ui.js"), artifact.script);
      await writeFile(join(dir, "ui.css"), artifact.style);
    }
    const { plugin, review } = await registry.inspect(dir);
    if (plugin.id !== artifact.manifest.name) invalid("项目名称已变更");
    const records = registry.registrations();
    if (
      records.some(
        (item) => item.id === plugin.id && item.workspaceId !== workspaceId,
      )
    )
      invalid("此插件标识已被其他包使用");
    if (
      records.some(
        (item) => item.workspaceId === workspaceId && item.id !== plugin.id,
      )
    )
      invalid("此项目已发布为其他插件，请先移除旧包");
    if (!publish) {
      const metadata = { ...plugin, path: undefined };
      return { ...metadata, review };
    }
    if (review !== input.review) invalid("发布内容发生变化，请重新确认");
    await publish(plugin.id);
    return descriptor(await registry.install(dir, true, review, workspaceId));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
