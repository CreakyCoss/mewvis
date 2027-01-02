import {
  serviceDependencies,
  serviceMethodKey,
  type Json,
  type PluginContribution,
  type PluginDescriptor,
  type ServiceMethod,
} from "@mewvis/plugin-contracts";
import { planPluginBindings, type ContributionRef } from "./catalog.js";

type Method = ServiceMethod & {
  name: string;
  audience: readonly string[];
  resource?: string;
  issues?: { collection: string; field: string };
  requiresReference?: { from: string; field: string };
};
type Page = Pick<PluginContribution, "requires" | "optional"> & { id: string };
const dependency = ({ service, major, method }: ServiceMethod) => ({ service, major, methods: [method] });

/** Build one read binding. Page consumers are added only after their own declarations resolve. */
export function planDeclaredRead(packageId: string, item: Method, consumer: ContributionRef) {
  const provider = { packageId, localId: item.name };
  const method = dependency(item);
  const packages: PluginDescriptor[] = [
    {
      schemaVersion: 1,
      packageId,
      applicationId: packageId,
      contributions: [{ kind: "service", localId: provider.localId, binding: "pluginRead", ...method }],
    },
  ];
  if (item.audience.includes("host-chat"))
    packages.push({
      schemaVersion: 1,
      packageId: consumer.packageId,
      contributions: [
        { kind: "tool", localId: consumer.localId, binding: "pluginRead", audience: "host-chat", requires: [method] },
      ],
    });
  const { service, major } = item;
  return { provider, catalog: planPluginBindings(packages, [{ service, major, method: item.method }]) };
}

// Resolve every required dependency before creating the first grant. Ambiguity fails closed.
export function planPageReads<A extends { id: string }, M extends Method>(
  page: Page,
  providers: readonly { app: A; items: readonly M[] }[],
) {
  const index = new Map<string, { app: A; item: M } | null>();
  for (const { app, items } of providers) {
    if (app.id === page.id) continue;
    for (const item of items) {
      if (!item.audience.includes("application")) continue;
      const key = serviceMethodKey(item);
      index.set(key, index.has(key) ? null : { app, item });
    }
  }
  const bindings = [];
  const { id, requires, optional } = page;
  const contribution = { kind: "app", localId: "page", binding: "page" } as const;
  for (const { group, ref } of serviceDependencies({ ...contribution, requires, optional })) {
    const key = serviceMethodKey(ref);
    const provider = index.get(key);
    const required = group === "requires";
    if (!provider) {
      if (required) return { ok: false as const, key };
      continue;
    }
    const consumer: PluginDescriptor = {
      schemaVersion: 1,
      packageId: id,
      applicationId: id,
      contributions: [{ ...contribution, requires: [dependency(ref)] }],
    };
    bindings.push({ ...provider, key, required, consumer });
  }
  return { ok: true as const, bindings };
}

const field = (value: Json, key: string) =>
  value && typeof value === "object" && !Array.isArray(value) ? value[key] : undefined;
export function readResource(item: Method, input: Json) {
  const ref = item.resource && field(input, item.resource);
  if (ref === undefined) return item.name;
  return typeof ref === "string" && ref.length > 0 && ref.length <= 512 ? ref : undefined;
}

export function matchesReadResource(item: Method, input: Json, result: Json) {
  const resource = item.resource;
  if (!resource) return true;
  const ref = field(input, resource);
  if (ref === undefined) return true;
  if (field(result, resource) !== ref) return false;
  if (!item.issues) return true;
  const rows = field(result, item.issues.collection);
  return Array.isArray(rows) && rows.every((row) => field(row, resource) === ref);
}

/** One instance per frame or chat grant. References never cross providers or consumer lifetimes. */
export class IssuedReferences {
  private readonly entries = new Map<string, Set<string>>();
  clear() {
    this.entries.clear();
  }
  access(packageId: string, item: Pick<Method, "name" | "requiresReference" | "issues">) {
    const key = (name: string) => JSON.stringify([packageId, name]);
    return {
      allows: (input: Json) => {
        const rule = item.requiresReference;
        if (!rule) return true;
        const ref = field(input, rule.field);
        return typeof ref === "string" && !!this.entries.get(key(rule.from))?.has(ref);
      },
      received: (output: Json) => {
        if (!item.issues) return true;
        const rows = field(output, item.issues.collection);
        if (!Array.isArray(rows)) return false;
        const name = key(item.name);
        const refs = this.entries.get(name) ?? new Set<string>();
        for (const row of rows) {
          const ref = field(row, item.issues.field);
          if (typeof ref === "string") refs.add(ref);
        }
        this.entries.set(name, refs);
        return true;
      },
    };
  }
}
