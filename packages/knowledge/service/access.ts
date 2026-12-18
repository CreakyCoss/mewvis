import {
  KNOWLEDGE_METHODS,
  isKnowledgeMethod,
  type KnowledgeMethod,
  type KnowledgeRequest,
} from "@mewvis/knowledge-sdk";
import type { KnowledgeAccess } from "./types.js";
import { fail } from "./util.js";
export interface AccessView {
  subjectId: string;
  ids: readonly string[] | undefined;
  methods: ReadonlySet<KnowledgeMethod>;
}
export const view = (access: KnowledgeAccess): AccessView => {
  if (
    !access ||
    typeof access.subjectId !== "string" ||
    !access.subjectId.trim() ||
    access.subjectId.length > 256 ||
    Object.keys(access).some(
      (key) => !["subjectId", "knowledgeBaseIds", "methods"].includes(key),
    )
  )
    fail("INVALID_ARGUMENT", "Invalid trusted knowledge access context");
  if (
    access.knowledgeBaseIds !== undefined &&
    (!Array.isArray(access.knowledgeBaseIds) ||
      access.knowledgeBaseIds.length > 2048 ||
      access.knowledgeBaseIds.some(
        (id) => typeof id !== "string" || !id.trim(),
      ))
  )
    fail("INVALID_ARGUMENT", "Invalid knowledge access scope");
  if (
    access.methods !== undefined &&
    (!Array.isArray(access.methods) ||
      access.methods.some((method) => !isKnowledgeMethod(method)))
  )
    fail("INVALID_ARGUMENT", "Invalid knowledge method grants");
  const ids =
    access.knowledgeBaseIds === undefined
      ? undefined
      : [...new Set(access.knowledgeBaseIds)].sort();
  const methods = new Set(access.methods ?? KNOWLEDGE_METHODS);
  if (ids !== undefined) methods.delete("bases.create");
  return { subjectId: access.subjectId, ids, methods };
};
export const authorize = (request: KnowledgeRequest, access: AccessView) => {
  if (!access.methods.has(request.method))
    fail("PERMISSION_DENIED", "Knowledge operation is not granted");
  const params = request.params;
  const ids =
    "knowledgeBaseIds" in params
      ? params.knowledgeBaseIds
      : "knowledgeBaseId" in params
        ? [params.knowledgeBaseId]
        : [];
  if (access.ids !== undefined && ids.some((id) => !access.ids!.includes(id)))
    fail("PERMISSION_DENIED", "Knowledge base access is not granted");
};
