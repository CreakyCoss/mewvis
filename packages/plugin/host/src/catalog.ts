import {
  pluginDescriptorSchema,
  serviceDependencies,
  serviceMethodKey,
  serviceMethodSchema,
  type PluginContribution,
  type PluginDescriptor,
  type ServiceMethod,
} from "@mewvis/plugin-contracts";

export type ContributionRef = { packageId: string; localId: string };

export type BindingIssue = {
  reason: "CONFLICT" | "UNKNOWN_METHOD" | "MISSING_PROVIDER" | "INCOMPATIBLE" | "PROVIDER_BLOCKED" | "CYCLE";
  optional: boolean;
  method?: ServiceMethod;
};

export interface PlannedContribution extends ContributionRef {
  kind: PluginContribution["kind"];
  blocked: boolean;
  issues: BindingIssue[];
  bindings: { method: ServiceMethod; provider: ContributionRef }[];
}

export interface PluginCatalog {
  methods: readonly ServiceMethod[];
  packages: PluginDescriptor[];
  contributions: PlannedContribution[];
}

type Entry = {
  ref: ContributionRef;
  item: PluginContribution;
  plan: PlannedContribution;
  dependencies: { method: ServiceMethod; optional: boolean; provider: Entry }[];
};

type Provider = { entry: Entry; methods: string[] };
type Providers = Map<string, Map<number, Provider[]>>;

function unique(keys: Set<string>, key: string, label: string) {
  if (keys.has(key)) throw new Error(`Duplicate ${label}: ${key}`);
  keys.add(key);
}

function diagnose(entry: Entry, issue: BindingIssue) {
  entry.plan.issues.push(issue);
  if (!issue.optional) entry.plan.blocked = true;
}

/** Build a static plan for one host-selected scope. No code loading or permission grants. */
export function planPluginBindings(descriptors: readonly unknown[], methods: readonly ServiceMethod[]): PluginCatalog {
  const packages = descriptors.map((raw) => pluginDescriptorSchema.parse(raw));
  for (const id of ["packageId", "applicationId", "extensionId"] as const) {
    const seen = new Set<string>();
    for (const pkg of packages) if (pkg[id]) unique(seen, pkg[id], id);
  }
  const entries: Entry[] = packages.flatMap(({ packageId, contributions }) =>
    contributions.map((item) => {
      const ref = { packageId, localId: item.localId };
      return {
        ref,
        item,
        plan: { ...ref, kind: item.kind, blocked: false, issues: [], bindings: [] },
        dependencies: [],
      };
    }),
  );
  const known = methods.map((method) => serviceMethodSchema.parse(method));
  const providers = indexProviders(entries, known);
  for (const entry of entries) {
    for (const { group, ref } of serviceDependencies(entry.item)) {
      connect(providers, entry, ref, group === "optional");
    }
  }
  resolveRequired(entries);
  for (const entry of entries) {
    for (const { provider, method, optional } of entry.dependencies) {
      if (provider.plan.blocked) {
        diagnose(entry, { reason: "PROVIDER_BLOCKED", optional, method });
      } else if (!entry.plan.blocked) {
        entry.plan.bindings.push({ method, provider: provider.ref });
      }
    }
  }
  return { methods: known, packages, contributions: entries.map((entry) => entry.plan) };
}

function indexProviders(entries: Entry[], methods: readonly ServiceMethod[]): Providers {
  const known = new Set<string>();
  for (const method of methods) unique(known, serviceMethodKey(method), "service method");

  const providers: Providers = new Map();
  for (const entry of entries) {
    const item = entry.item;
    if (item.kind !== "service") continue;
    const versions = providers.get(item.service) ?? new Map<number, Provider[]>();
    const group = versions.get(item.major) ?? [];
    // A collision disqualifies every contender, including the first one discovered.
    if (group.length === 1) diagnose(group[0].entry, { reason: "CONFLICT", optional: false });
    if (group.length) diagnose(entry, { reason: "CONFLICT", optional: false });
    group.push({ entry, methods: item.methods });
    versions.set(item.major, group);
    providers.set(item.service, versions);

    for (const method of item.methods) {
      const ref = { service: item.service, major: item.major, method };
      if (!known.has(serviceMethodKey(ref)))
        diagnose(entry, { reason: "UNKNOWN_METHOD", optional: false, method: ref });
    }
  }
  return providers;
}

function connect(providers: Providers, entry: Entry, method: ServiceMethod, optional: boolean) {
  const versions = providers.get(method.service);
  const group = versions?.get(method.major);
  if (!versions) {
    diagnose(entry, { reason: "MISSING_PROVIDER", method, optional });
  } else if (group && group.length > 1) {
    diagnose(entry, { reason: "CONFLICT", method, optional });
  } else if (!group?.[0].methods.includes(method.method)) {
    diagnose(entry, { reason: "INCOMPATIBLE", method, optional });
  } else {
    entry.dependencies.push({ method, optional, provider: group[0].entry });
  }
}

// Resolve required edges first. Optional integrations can be reported only after this pass.
function resolveRequired(entries: Entry[]) {
  const done = new Set<Entry>();
  const stack: Entry[] = [];
  function visit(entry: Entry) {
    if (done.has(entry)) return;
    const start = stack.indexOf(entry);
    if (start !== -1) {
      for (const member of stack.slice(start)) diagnose(member, { reason: "CYCLE", optional: false });
      return;
    }
    stack.push(entry);
    for (const { provider, optional } of entry.dependencies) {
      if (optional) continue;
      visit(provider);
      if (provider.plan.blocked) entry.plan.blocked = true;
    }
    stack.pop();
    done.add(entry);
  }
  for (const entry of entries) visit(entry);
}
