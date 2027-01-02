import { z } from "zod";

export const pluginSchemaVersion = 1;
const name = z
  .string()
  .max(128)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]*(?:\.[a-zA-Z0-9_-]+)*$/);
const applicationId = z
  .string()
  .max(214)
  .regex(/^(?:@[a-zA-Z0-9_-][\w.-]*\/)?[a-zA-Z0-9_-][\w.-]*$/);

const serviceVersion = {
  service: name,
  major: z.int().positive(),
};

export const serviceMethodSchema = z.strictObject({ ...serviceVersion, method: name });
export type ServiceMethod = z.infer<typeof serviceMethodSchema>;
export const serviceMethodKey = ({ service, major, method }: ServiceMethod) => `${service}@${major}/${method}`;

const serviceMethods = {
  ...serviceVersion,
  methods: z
    .array(name)
    .min(1)
    .refine((items) => items.length === new Set(items).size, "Duplicate service method"),
};
const dependency = z.strictObject(serviceMethods);
const entry = {
  localId: name,
  binding: name,
  requires: z.array(dependency).optional(),
  optional: z.array(dependency).optional(),
};
const audience = z.enum(["application", "session", "host-chat"]);

const contribution = z.discriminatedUnion("kind", [
  z.strictObject({ ...entry, kind: z.literal("app") }),
  z.strictObject({ ...entry, kind: z.literal("service"), ...serviceMethods }),
  z.strictObject({ ...entry, kind: z.literal("tool"), audience }),
  z.strictObject({ ...entry, kind: z.literal("skill"), audience }),
  z.strictObject({ ...entry, kind: z.literal("reference") }),
  z.strictObject({ ...entry, kind: z.literal("command") }),
  z.strictObject({ ...entry, kind: z.literal("view"), slot: name, order: z.int().optional() }),
  z.strictObject({ ...entry, kind: z.literal("settings") }),
  z.strictObject({ ...entry, kind: z.literal("event") }),
  z.strictObject({ ...entry, kind: z.literal("middleware") }),
]);
export type PluginContribution = z.infer<typeof contribution>;

export function* serviceDependencies(item: PluginContribution) {
  for (const group of ["requires", "optional"] as const) {
    for (const { service, major, methods } of item[group] ?? []) {
      for (const method of methods) yield { group, ref: { service, major, method } };
    }
  }
}

// Internal projection only. Installation, trust, grants and executable entries belong to the host.
export const pluginDescriptorSchema = z
  .strictObject({
    schemaVersion: z.literal(pluginSchemaVersion),
    packageId: z
      .string()
      .max(256)
      .regex(/^(?:[a-z0-9][\w.-]*\/)*(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/i),
    applicationId: applicationId.optional(),
    extensionId: name.optional(),
    category: z.enum(["application","extension","service"]).optional(),
    contributions: z.array(contribution),
  })
  .superRefine((pkg, ctx) => {
    const ids = new Set<string>();
    let hasPage = false;
    for (const [index, item] of pkg.contributions.entries()) {
      const path = ["contributions", index];
      if (ids.has(item.localId)) {
        ctx.addIssue({ code: "custom", path, message: "Duplicate contribution ID" });
      }
      ids.add(item.localId);
      if (item.kind === "app") {
        if (!pkg.applicationId || hasPage) {
          ctx.addIssue({ code: "custom", path, message: "An application identity can have one page" });
        }
        hasPage = true;
      }
      if ((item.kind === "tool" || item.kind === "skill") && item.audience === "application" && !pkg.applicationId) {
        ctx.addIssue({ code: "custom", path, message: "Application audience requires an application identity" });
      }
      const methods = new Set<string>();
      for (const { group, ref } of serviceDependencies(item)) {
        const key = serviceMethodKey(ref);
        if (methods.has(key)) {
          ctx.addIssue({ code: "custom", path: [...path, group], message: `Duplicate dependency ${key}` });
        }
        methods.add(key);
      }
    }
    if (pkg.category === "application" && !hasPage)
      ctx.addIssue({code:"custom", path:["category"],message:"An application requires a page"});
  });

export type PluginDescriptor = z.infer<typeof pluginDescriptorSchema>;
