import { Ajv } from "ajv";
import accessSchema from "@mewvis/chat-contracts/agent-access.schema.json" with { type: "json" };
import { z } from "zod";
import { invalid } from "../../shared/validation.js";
import { pluginPermissions, type Plugin } from "./manifest.js";
import { systemProvider } from "./system.js";

const validAccess = new Ajv().compile(accessSchema);
const metadata = z.object({
  displayName: z.string().trim().min(1),
  version: z.string().min(1),
  description: z.string().default(""),
  permissions: z
    .array(z.enum(pluginPermissions))
    .refine((list) => new Set(list).size === list.length),
  agentAccess: z
    .record(z.string(), z.unknown())
    .nullish()
    .refine((access) => access == null || validAccess(access)),
  headless: z.literal(false).optional(),
  ui: z.object({
    title: z.string().optional(),
    layout: z.enum(["workspace", "fullscreen"]).optional(),
    immersive: z.boolean().optional(),
  }),
});

// Project files may describe a page, never its runtime identity or a Node entry.
export function sandboxManifest(value: unknown) {
  const result = metadata.safeParse(value);
  if (!result.success) invalid("沙箱实例声明无效");
  return result.data;
}

export class PluginInstances {
  private readonly records = new Map<
    string,
    { owner: string; plugin: Plugin }
  >();

  get(id: string) {
    return this.records.get(id);
  }
  get size() {
    return this.records.size;
  }
  values() {
    return Array.from(this.records.values(), (entry) => entry.plugin);
  }

  // The caller serializes activation with owner changes and approves the sandbox
  // permissions first. No instance is added to the installed plugin registry.
  async activate(
    owner: Plugin,
    key: string,
    manifest: ReturnType<typeof sandboxManifest>,
    revoke: (id: string) => Promise<void>,
    sync: (instances: Plugin[]) => Promise<unknown>,
  ) {
    const grant = systemProvider(owner.id);
    if (
      !grant ||
      owner.source !== "bundled" ||
      !owner.enabled ||
      owner.error ||
      !/^[a-z0-9][a-z0-9_-]{0,127}$/i.test(key)
    )
      invalid("无效的插件实例或提供者");
    const id = grant.instanceNamespace + key;
    const plugin: Plugin = {
      id,
      source: "instance",
      name: manifest.displayName,
      description: manifest.description,
      version: manifest.version,
      enabled: true,
      defaultEnabled: false,
      permissions: manifest.permissions,
      agentAccess: manifest.agentAccess ?? null,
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
    const previous = this.get(id)?.plugin;
    if (previous && JSON.stringify(previous) === JSON.stringify(plugin))
      return previous;
    if (
      previous &&
      (JSON.stringify([...previous.permissions].sort()) !==
        JSON.stringify([...plugin.permissions].sort()) ||
        JSON.stringify(previous.agentAccess) !==
          JSON.stringify(plugin.agentAccess))
    ) {
      this.records.delete(id);
      await revoke(id);
    }
    // Expose the instance only after the worker accepts the new catalog. A
    // failed metadata refresh leaves an existing, still-authorized page intact.
    await sync([...this.values().filter((item) => item.id !== id), plugin]);
    this.records.set(id, { owner: owner.id, plugin });
    return plugin;
  }

  release(owner: string) {
    const ids: string[] = [];
    for (const [id, entry] of this.records) {
      if (entry.owner !== owner) continue;
      this.records.delete(id);
      ids.push(id);
    }
    return ids;
  }
}
