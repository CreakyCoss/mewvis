import { invalid } from "../../shared/validation.js";
import type { Plugin } from "./manifest.js";
import { systemProvider } from "./system.js";

// Short-lived UI instances are never installed and have no native entry point.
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
  register(owner: string, plugin: Plugin) {
    const binding = systemProvider(owner);
    if (!binding || !plugin.id.startsWith(binding.namespace) || plugin.entry)
      invalid("无效的插件实例");
    this.records.set(plugin.id, { owner, plugin });
  }
  delete(id: string) {
    this.records.delete(id);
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
