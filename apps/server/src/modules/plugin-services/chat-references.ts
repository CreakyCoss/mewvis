import type { DeclaredServices } from "./declared-services.js";
import type { ReferenceLevel } from "@mewvis/plugin-sdk/references";
import { activeReferences } from "../plugins/manifest.js";
import {
  invalid,
  ServiceError,
  onlyKeys,
  object,
  nonempty,
  type JsonObject,
} from "../../shared/validation.js";
import type { Serial } from "../../shared/serial.js";
import type { ServiceTool } from "../agent/runtime/supervisor.js";

type Reference = {
  pluginId: string;
  controller: AbortController;
  tools: ServiceTool[];
};
type Session = Map<string, Reference>;

type Target = { pluginId: string; referenceId: string; resourceIds: string[] };
function target(input: unknown): Target {
  const data = object(input);
  onlyKeys(data, ["pluginId", "referenceId", "resourceIds"]);
  const resourceIds = data.resourceIds ?? [];
  if (
    !Array.isArray(resourceIds) ||
    resourceIds.length > 4 ||
    resourceIds.some((id) => typeof id !== "string" || !id || id.length > 512)
  )
    invalid("引用资源路径无效");
  return {
    pluginId: nonempty(data.pluginId, "pluginId"),
    referenceId: nonempty(data.referenceId, "referenceId"),
    resourceIds,
  };
}
const denied = () =>
  new ServiceError(
    403,
    "PERMISSION_DENIED",
    "引用入口或资源不可用，请重新选择",
  );
type Provider = Awaited<ReturnType<DeclaredServices["catalog"]>>[number];
function entries({ app, chat }: Provider) {
  return activeReferences(app, chat);
}
type Choice = { id: string; label: string };

export class ChatReferences {
  private readonly sessions = new Map<string, Session>();
  private readonly opening = new Map<string, symbol>();

  constructor(
    private readonly services: DeclaredServices,
    private readonly serial: Serial,
  ) {}

  async list() {
    return (await this.services.catalog()).flatMap((provider) =>
      entries(provider).map(
        ({ id, label, description, keywords, icon, levels }) => ({
          pluginId: provider.app.id,
          pluginName: provider.app.name,
          referenceId: id,
          label,
          description,
          keywords,
          icon,
          levels: (levels ?? []).map((level) => level.label),
        }),
      ),
    );
  }

  private async options(
    provider: Provider,
    level: ReferenceLevel,
    parent?: string,
  ) {
    const method = provider.chat.find((item) => item.name === level.method);
    if (!method) throw denied();
    const controller = new AbortController();
    const [tool] = this.services.tools(
      "selector",
      provider.app,
      [method],
      controller.signal,
    );
    try {
      const result = await tool.execute(
        level.parentField ? { [level.parentField]: parent } : {},
        controller.signal,
      );
      const rows = result[level.collection ?? method.resultKey!];
      if (!Array.isArray(rows)) throw denied();
      const ids = new Set<string>();
      const choices: Choice[] = [];
      for (const row of rows) {
        const id = row?.[level.value],
          label = row?.[level.title];
        if (
          typeof id !== "string" ||
          !id ||
          id.length > 512 ||
          ids.has(id) ||
          typeof label !== "string" ||
          !label.trim()
        )
          throw denied();
        ids.add(id);
        choices.push({ id, label: label.slice(0, 256) });
      }
      return choices;
    } finally {
      controller.abort();
    }
  }

  // Re-resolve every level from the provider, including on submit. Neither a
  // display label nor a client-supplied resource ID constitutes a grant.
  private async resolve(catalog: Provider[], selection: Target) {
    const provider = catalog.find((item) => item.app.id === selection.pluginId);
    if (!provider) throw denied();
    const ref = entries(provider).find(
      (item) => item.id === selection.referenceId,
    );
    if (!ref) throw denied();
    const levels = ref.levels ?? [];
    if (selection.resourceIds.length > levels.length) throw denied();
    let selected: Choice | undefined;
    for (const [index, id] of selection.resourceIds.entries()) {
      const choices = await this.options(provider, levels[index], selected?.id);
      selected = choices.find((item) => item.id === id);
      if (!selected) throw denied();
    }
    return {
      provider,
      selected,
      ref,
      nextLevel: levels[selection.resourceIds.length],
    };
  }

  async search(input: JsonObject) {
    const { query = "", ...args } = input;
    if (typeof query !== "string" || query.length > 256) invalid("搜索词无效");
    const { provider, selected, nextLevel } = await this.resolve(
      await this.services.catalog(),
      target(args),
    );
    if (!nextLevel) throw denied();
    const rows = await this.options(provider, nextLevel, selected?.id);
    return rows
      .filter((row) =>
        row.label
          .toLocaleLowerCase()
          .includes(query.trim().toLocaleLowerCase()),
      )
      .slice(0, 80);
  }

  async submit<T>(
    scope: string,
    input: unknown,
    run: (tools: ServiceTool[]) => T,
  ) {
    if (input === undefined)
      return run(
        Array.from(this.sessions.get(scope)?.values() ?? []).flatMap(
          (entry) => entry.tools,
        ),
      );
    if (!Array.isArray(input) || input.length > 16) invalid("对话引用无效");
    const ids = input.map(target);
    // Only changing references needs the application registry lock. A normal turn
    // must not wait behind package operations.
    const request = Symbol();
    this.opening.set(scope, request);
    try {
      return await this.serial.run(async () => {
        const catalog = await this.services.catalog();
        const selected = await Promise.all(
          ids.map(async (selection) => {
            const { provider, ref, selected, nextLevel } = await this.resolve(
              catalog,
              selection,
            );
            if (nextLevel) throw denied();
            return {
              app: provider.app,
              chat: provider.chat.filter((method) =>
                ref.services.includes(method.name),
              ),
              selected,
              key: JSON.stringify(selection),
            };
          }),
        );
        if (this.opening.get(scope) !== request)
          throw new ServiceError(409, "REFERENCE_CANCELLED", "对话引用已失效");
        const current = this.sessions.get(scope);
        const names = selected.flatMap(({ chat }) =>
          chat.map((method) => method.name),
        );
        if (new Set(names).size !== names.length)
          invalid("引用的工具重名，请只选择其中一个范围");
        const next: Session = new Map();
        for (const { app, chat, selected: choice, key } of selected) {
          const previous = current?.get(key);
          if (previous) next.set(key, previous);
          else {
            const controller = new AbortController();
            next.set(key, {
              pluginId: app.id,
              controller,
              tools: this.services.tools(
                scope,
                app,
                chat,
                controller.signal,
                choice,
              ),
            });
          }
        }
        let result: T;
        try {
          result = run([...next.values()].flatMap((entry) => entry.tools));
        } catch (error) {
          next.forEach((entry, id) => {
            if (!current?.has(id)) entry.controller.abort();
          });
          throw error;
        }
        current?.forEach((entry, id) => {
          if (!next.has(id)) entry.controller.abort();
        });
        if (next.size) this.sessions.set(scope, next);
        else this.sessions.delete(scope);
        return result;
      });
    } finally {
      if (this.opening.get(scope) === request) this.opening.delete(scope);
    }
  }

  invalidate(id: string) {
    for (const [scope, session] of this.sessions) {
      for (const [key, entry] of session)
        if (entry.pluginId === id) {
          entry.controller.abort();
          session.delete(key);
        }
      if (!session.size) this.sessions.delete(scope);
    }
  }

  revoke(scope: string) {
    this.opening.delete(scope);
    this.sessions.get(scope)?.forEach((entry) => entry.controller.abort());
    this.sessions.delete(scope);
  }

  close() {
    this.opening.clear();
    for (const scope of this.sessions.keys()) this.revoke(scope);
  }
}
