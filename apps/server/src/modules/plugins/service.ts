import { PluginError } from "@mewvis/plugin-host/services/error";
import type { WorkspacePluginActions } from "./workspace.js";
import type { PluginRegistry } from "./registry.js";
import { descriptor } from "./manifest.js";
import {
  ExtensionViews,
  type ExtensionViewServices,
} from "@mewvis/plugin-host/ui/server";
import type { JsonObject as ExtensionConfig } from "@mewvis/plugin-host/native";
import {
  object,
  onlyKeys,
  nonempty,
  ServiceError,
  type JsonObject,
} from "../../shared/validation.js";

/** Only the management commands can install packages. Views can write their own configuration. */
export class Plugins {
  private readonly views: ExtensionViews;
  constructor(
    private readonly registry: PluginRegistry,
    private readonly services?: ExtensionViewServices,
    private readonly onChanged?: (
      id: string,
      enabled: boolean,
    ) => Promise<void>,
    private readonly workspace?: WorkspacePluginActions,
  ) {
    this.views = new ExtensionViews(
      {
        list: () => registry.registrations(),
        configure: (id, patch) =>
          registry.serial.run(() => registry.configure(id, patch)),
      },
      services,
    );
  }

  private async changed(id: string, enabled?: boolean) {
    this.views.invalidate();
    try {
      if (enabled === false) await this.workspace?.revoke(id);
      if (enabled !== undefined) await this.onChanged?.(id, enabled);
    } finally {
      this.services?.changed();
    }
  }

  commands() {
    const guarded =
      (action: (input: JsonObject) => unknown) => async (input: JsonObject) => {
        try {
          return await action(input);
        } catch (error) {
          if (error instanceof ServiceError) throw error;
          if (error instanceof PluginError)
            throw new ServiceError(error.status, error.code, error.message);
          throw new ServiceError(
            400,
            "PLUGIN_INVALID",
            error instanceof Error ? error.message : String(error),
          );
        }
      };
    return {
      ...this.views.commands(guarded),
      ...(this.workspace && {
        invoke_workspace_plugin_action: guarded((input) =>
          this.workspace!.invoke(input),
        ),
      }),

      list_plugins: guarded(async (input) => {
        onlyKeys(input, []);
        return (await this.registry.list()).map(descriptor);
      }),
      inspect_plugin: guarded(async (input) => {
        onlyKeys(input, ["sourcePath"]);
        const { plugin, review } = await this.registry.inspect(
          nonempty(input.sourcePath, "sourcePath"),
        );
        return { ...plugin, review };
      }),
      install_plugin: guarded((input) =>
        this.registry.serial.run(async () => {
          onlyKeys(input, ["sourcePath", "enabled", "review"]);
          const plugin = await this.registry.install(
            nonempty(input.sourcePath, "sourcePath"),
            optionalEnabled(input.enabled),
            input.review === undefined
              ? undefined
              : nonempty(input.review, "review"),
          );
          await this.changed(plugin.id, plugin.enabled);
          return descriptor(plugin);
        }),
      ),
      configure_plugin: guarded((input) =>
        this.registry.serial.run(async () => {
          onlyKeys(input, ["id", "enabled", "config"]);
          const id = nonempty(input.id, "id");
          const enabled = optionalEnabled(input.enabled);
          if (enabled === undefined && input.config === undefined)
            throw new ServiceError(
              400,
              "INVALID_ARGUMENT",
              "请指定启停状态或配置",
            );
          const plugin = await this.registry.configure(id, {
            ...(enabled !== undefined && { enabled }),
            ...(input.config !== undefined && {
              config: object(input.config) as ExtensionConfig,
            }),
          });
          await this.changed(id, enabled);
          return descriptor(plugin);
        }),
      ),
      remove_plugin: guarded((input) =>
        this.registry.serial.run(async () => {
          onlyKeys(input, ["id"]);
          const id = nonempty(input.id, "id");
          const result = await this.registry.remove(id);
          await this.changed(id, false);
          return result;
        }),
      ),
    };
  }
}

function optionalEnabled(value: unknown) {
  if (value !== undefined && typeof value !== "boolean")
    throw new ServiceError(400, "INVALID_ARGUMENT", "enabled 必须为布尔值");
  return value;
}
