import { randomUUID } from "node:crypto";
import { stat } from "node:fs/promises";
import { join } from "node:path";
import { serviceMethodKey, type Json } from "@mewvis/plugin-contracts";
import {
  ReadService,
  type ReadOptions,
  type PageAccess,
  type IssuedReferences,
} from "@mewvis/plugin-host";
import { trusted } from "../plugins/manifest.js";
import type { PluginRuntime } from "../plugins/runtime.js";
import type { PluginRegistry } from "../plugins/registry.js";
import { ServiceError } from "../../shared/validation.js";
import { ServiceFrames } from "./frames.js";

// Reuse grants across a child restart only while the bundled installation remains unchanged.
async function fileRevision(path: string) {
  const { dev, ino, size, mtimeNs, ctimeNs } = await stat(path, {
    bigint: true,
  });
  return [path, dev, ino, size, mtimeNs, ctimeNs].map(String);
}

// Owned by the local Server. Only trusted bootstrap code receives these management handles.
export class PluginServices {
  readonly frames = new ServiceFrames();
  private readonly registered = new Map<
    string,
    { applicationId: string; close(): void }
  >();
  private closed = false;

  constructor(
    private readonly packages: PluginRegistry,
    private readonly host: PluginRuntime,
  ) {}

  private async installation(applicationId: string) {
    const app = await this.packages.authorize(applicationId);
    if (!trusted(app) || typeof app.version !== "string")
      throw new ServiceError(
        403,
        "PLUGIN_SOURCE_INVALID",
        "只允许已审核的插件",
      );
    const revision = JSON.stringify([
      app.version,
      await fileRevision(join(app.path, "package.json")),
      ...(app.entry ? [await fileRevision(app.entry)] : []),
    ]);
    return {
      version: app.version,
      revision,
      local: app.source === "installed",
    };
  }

  async registerRead<I extends Json, O extends Json>(
    options: ReadOptions<I, O>,
  ) {
    const { method, provider, catalog } = options;
    const applicationId = catalog.packages.find(
      (p) => p.packageId === provider.packageId,
    )?.applicationId;
    const key = serviceMethodKey(method.ref);
    if (this.closed || !applicationId || this.registered.has(key))
      throw new ServiceError(
        409,
        "PLUGIN_BINDING_INVALID",
        "服务未关联应用、重复登记或已关闭",
      );
    // Leave room for RPC metadata under the host's 4 MiB frame and 65 s deadline.
    if (
      method.limits.timeoutMs > 60_000 ||
      Math.max(method.limits.maxInputBytes, method.limits.maxOutputBytes) >
        4 * 1024 * 1024 - 8192
    )
      throw new ServiceError(
        400,
        "PLUGIN_LIMITS_INVALID",
        "服务限制超过应用宿主的传输范围",
      );
    const service = new ReadService(options);
    const installed = new AbortController();
    const installationId = randomUUID();
    let source: string | undefined;
    let pending: Promise<void> | undefined;
    let lifetime: AbortSignal | undefined;
    const close = () => {
      if (this.registered.get(key) !== record) return;
      this.registered.delete(key);
      this.frames.unregister(key);
      installed.abort();
      service.dispose();
    };
    const record = { applicationId, close };
    this.registered.set(key, record);
    const bind = async () => {
      const {
        version,
        revision: current,
        local,
      } = await this.installation(applicationId);
      if (
        (source !== undefined && source !== current) ||
        this.registered.get(key) !== record
      )
        throw new ServiceError(
          403,
          "PLUGIN_SOURCE_INVALID",
          "服务来源或安装实例已变化",
        );
      const endpoint = await this.host.openPluginRead(
        {
          applicationId,
          version,
          method: method.ref,
        },
        method.limits.timeoutMs,
      );
      service.bind({
        installationId,
        signal: endpoint.signal,
        read: async (input, context) => {
          // An already-open tab or chat may outlive a manual edit to the installed package.
          if (local) {
            const latest = await this.installation(applicationId).catch(
              () => undefined,
            );
            if (latest?.revision !== current) {
              close();
              throw new ServiceError(
                403,
                "PLUGIN_SOURCE_INVALID",
                "已审核的插件内容发生变化",
              );
            }
          }
          context.signal.throwIfAborted();
          return endpoint.read(input, context);
        },
      });
      source = current;
      lifetime = endpoint.signal;
      lifetime.addEventListener(
        "abort",
        () => {
          if (this.registered.get(key) === record)
            this.frames.disconnectMethod(key);
        },
        { once: true },
      );
    };
    const rebind = async () => {
      if (this.registered.get(key) !== record)
        throw new ServiceError(409, "PLUGIN_REVOKED", "服务登记已失效");
      if (lifetime && !lifetime.aborted) return;
      pending ??= bind()
        .catch((error) => {
          close();
          throw error;
        })
        .finally(() => {
          pending = undefined;
        });
      await pending;
    };
    await rebind();
    const bindPage = async (
      id: string,
      access?: (issued: IssuedReferences) => PageAccess,
    ) => {
      const entry = service.page(id);
      if (!entry)
        throw new ServiceError(403, "PLUGIN_PAGE_DENIED", "页面未声明该服务");
      const { revision } = await this.installation(id);
      const document = await this.host.invoke("uiDocument", {
        applicationId: id,
      });
      if (!lifetime || lifetime.aborted || this.registered.get(key) !== record)
        throw new ServiceError(409, "PLUGIN_REVOKED", "服务登记已失效");
      const principal = {
        packageId: entry.packageId,
        localId: entry.localId,
        installationId: randomUUID(),
        scope: "local/application",
      };
      return this.frames.register({
        applicationId: id,
        method: key,
        document,
        current: async () =>
          (await this.installation(id)).revision === revision,
        connect: (issued) => {
          if (!access) return service.connect(principal);
          const frame = { ...principal, installationId: randomUUID() };
          service.grantPage(frame, access(issued));
          const client = service.connect(frame);
          return {
            ...client,
            close: () => {
              client.close();
              service.revoke(frame);
            },
          };
        },
        revoke: () => service.revoke(principal),
        grant: (resources) => service.grant(principal, resources),
      });
    };
    return Object.freeze({
      signal: installed.signal,
      bindPage,
      addPages: service.addPages.bind(service),
      connect: service.connect.bind(service),
      grant: service.grant.bind(service),
      revoke: service.revoke.bind(service),
      rebind,
      close,
    });
  }

  invalidate(applicationId: string) {
    this.frames.invalidate(applicationId);
    for (const record of this.registered.values()) {
      if (record.applicationId === applicationId) record.close();
    }
  }

  close() {
    this.closed = true;
    for (const record of this.registered.values()) record.close();
  }
}
