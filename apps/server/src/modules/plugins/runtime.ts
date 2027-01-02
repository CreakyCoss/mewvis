import { PRODUCT_KEYS } from "@mewvis/product-config";
import type { ReadBinding } from "@mewvis/plugin-contracts";
import { ServiceError, type JsonObject } from "../../shared/validation.js";
import { PluginProcess } from "./process.js";

type WorkerArgs = ConstructorParameters<typeof PluginProcess>;
/** Keep bundled workers warm. Locally installed code has its own lifetime and RPC connection. */
export class PluginRuntime {
  private readonly builtin: PluginProcess;
  private readonly installed = new Map<string, PluginProcess>();
  private closed = false;
  constructor(
    private readonly config: WorkerArgs[0],
    private readonly registry: WorkerArgs[1],
    private readonly data: WorkerArgs[2],
    private readonly events: WorkerArgs[3],
    private readonly files?: WorkerArgs[4],
    private readonly media?: WorkerArgs[5],
  ) {
    this.builtin = this.create();
  }
  private create(id?: string) {
    return new PluginProcess(
      this.config,
      this.registry,
      this.data,
      this.events,
      this.files,
      this.media,
      id,
    );
  }
  private async resolve(id: unknown, permission?: string) {
    const plugin = await this.registry.authorize(id, permission);
    if (this.closed)
      throw new ServiceError(503, "SERVER_CLOSING", "服务正在关闭");
    if (plugin.source !== "installed") return this.builtin;
    let worker = this.installed.get(plugin.id);
    if (!worker) {
      worker = this.create(plugin.id);
      this.installed.set(plugin.id, worker);
    }
    return worker;
  }
  async executeAgentTool(call: JsonObject, workspacePath: string) {
    const worker = await this.resolve(call.applicationId, "chat");
    return worker.executeAgentTool(call, workspacePath);
  }
  async invoke(method: string, params: JsonObject) {
    if (method.startsWith("plugin."))
      throw new ServiceError(403, "PERMISSION_DENIED", "服务需要单独绑定");
    const worker =
      method === "instanceCatalog"
        ? this.builtin
        : await this.resolve(params?.applicationId);
    return worker.invoke(method, params);
  }
  async openPluginRead(binding: ReadBinding, timeoutMs: number) {
    return (await this.resolve(binding.applicationId)).openPluginRead(
      binding,
      timeoutMs,
    );
  }
  post(input: JsonObject) {
    for (const worker of this.installed.values())
      if (worker.owns(input.connectionId)) return worker.post(input);
    return this.builtin.post(input);
  }
  async stop(id?: string) {
    if (!id) {
      await Promise.all(
        [this.builtin, ...this.installed.values()].map((worker) =>
          worker.stop(),
        ),
      );
      return;
    }
    const worker = this.installed.get(id);
    if (worker) {
      await worker.close();
      this.installed.delete(id);
    } else if (
      this.registry.registrations().some((record) => {
        if (record.id !== id || record.source !== "bundled") return false;
        // Only a page or a Node entry is loaded into the shared worker.
        const manifest = record.packageJson?.[PRODUCT_KEYS.pluginManifest];
        return !manifest || manifest.app || manifest.ui;
      })
    ) {
      await this.builtin.stop();
    }
  }
  async close() {
    this.closed = true;
    await Promise.all(
      [this.builtin, ...this.installed.values()].map((worker) =>
        worker.close(),
      ),
    );
    this.installed.clear();
  }
}
