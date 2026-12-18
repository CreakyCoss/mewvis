import type {
  KnowledgeBase,
  KnowledgeDocument,
  KnowledgeCapabilities,
} from "@mewvis/knowledge-sdk";

/** A base may narrow the limits and grants of its service. Missing counts are unknown. */
export function availableBase(
  base: KnowledgeBase,
  service: KnowledgeCapabilities,
): KnowledgeBase {
  const own = base.capabilities;
  const limits = { ...service.limits, ...own.limits };
  for (const key of Object.keys(limits) as Array<keyof typeof limits>) {
    limits[key] = Math.min(
      service.limits?.[key] ?? Infinity,
      own.limits?.[key] ?? Infinity,
    );
  }
  const fileExtensions =
    service.fileExtensions?.filter(
      (ext) =>
        !own.fileExtensions ||
        own.fileExtensions.some(
          (value) => value.toLowerCase() === ext.toLowerCase(),
        ),
    ) ?? own.fileExtensions;
  return {
    ...base,
    capabilities: {
      ...own,
      limits,
      methods: own.methods.filter((method) => service.methods.includes(method)),
      idempotency: service.idempotency && own.idempotency,
      searchModes: own.searchModes.filter((mode) =>
        service.searchModes.includes(mode),
      ),
      filterOperators: own.filterOperators.filter((op) =>
        service.filterOperators.includes(op),
      ),
      ...(fileExtensions ? { fileExtensions } : {}),
    },
  };
}
export function acceptsFiles(c: KnowledgeCapabilities) {
  return (
    c.fileExtensions?.length !== 0 &&
    [
      "documents.importFiles",
      "attachments.createUpload",
      "attachments.completeUpload",
    ].every((method) => c.methods.includes(method))
  );
}

export function importModes(
  c: KnowledgeCapabilities | undefined,
  replacement?: KnowledgeDocument,
) {
  const allowFiles = Boolean(c && acceptsFiles(c));
  const allowText = Boolean(
    c?.methods.includes("documents.import") &&
    (!replacement || replacement.externalId),
  );
  return { allowFiles, allowText, available: allowFiles || allowText };
}
