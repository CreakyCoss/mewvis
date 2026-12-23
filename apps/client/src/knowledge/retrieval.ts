import { waitForShared } from "./wait";
import { createExcerptSelector, focusedEvidence } from "@mewvis/knowledge-app/excerpts";
import type { ChatKnowledge, ChatKnowledgeDocument, KnowledgeCitation } from "@mewvis/chat-contracts";
import type { KnowledgeConnection, KnowledgeSearchHit, KnowledgeWorkspace } from "@mewvis/knowledge-sdk";
import { getKnowledgeClient, knowledgeConnection } from "./connection";

export interface KnowledgeOption {
  value: string;
  label: string;
  connectionKey: string;
  connectionName: string;
  providerId: string;
  providerName?: string;
  documentSelection?: boolean;
  documentCount?: number;
  description: string;
  isDefault: false;
}

type Target = {
  option: KnowledgeOption;
  connectionId: string;
  baseId: string;
  limit: number;
  readable: boolean;
};
export interface Directory {
  targets: Target[];
  notice?: string;
}

const maxHits = 8;
const retrievalTimeoutMs = 30_000;

function checkSession(client: KnowledgeWorkspace, signal: AbortSignal) {
  signal.throwIfAborted();
  const state = knowledgeConnection.getSnapshot();
  if (client !== state.client) throw new Error("知识库服务已切换");
  return state.service?.settings.mode === "external" ? state.service.settings.endpoint : "managed";
}

// IDs exposed to applications and saved in chat options never include endpoints or credentials.
// Same-URL restarts preserve bindings. Changing a provider's data space invalidates them.
async function targetKey(scope: string, serviceId: string, connectionId: string, baseId: string) {
  const bytes = new TextEncoder().encode(JSON.stringify([scope, serviceId, connectionId, baseId]));
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return "kb1:" + Array.from(digest, (n) => n.toString(16).padStart(2, "0")).join("");
}

async function useConnection<T>(
  client: KnowledgeWorkspace,
  id: string,
  signal: AbortSignal,
  read: (kb: KnowledgeConnection) => Promise<T>,
) {
  checkSession(client, signal);
  const kb = await client.open(id, { signal });
  try {
    const data = await read(kb);
    checkSession(client, signal);
    return data;
  } finally {
    await kb.close();
  }
}

// Keep failures local to a connection and avoid opening all providers at once.
async function settle<T, U>(items: T[], run: (item: T) => Promise<U>) {
  const results: (U | undefined)[] = new Array(items.length).fill(undefined);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(items.length, 4) }, async () => {
      while (next < items.length) {
        const i = next++;
        try {
          results[i] = await run(items[i]);
        } catch {
          /* Missing result is reported to the caller. */
        }
      }
    }),
  );
  return results;
}

async function loadDirectory(client: KnowledgeWorkspace, signal: AbortSignal): Promise<Directory> {
  const scope = checkSession(client, signal);
  const { connections, providers, unavailable } = await client.catalog.list({ signal, timeoutMs: 3000 });
  const providerNames = new Map(providers.map((provider) => [provider.id, provider.name]));
  const names = new Map<string, number>();
  const targets: Target[] = [];
  for (const { id, name, provider, service, bases } of connections) {
    const { serviceId, capabilities } = service;
    if (!capabilities.methods.includes("search")) continue;
    const count = (names.get(name) ?? 0) + 1;
    names.set(name, count);
    const connectionName = count === 1 ? name : name + " (" + count + ")";
    // Keep connection identity opaque in application snapshots, even for same-name connections.
    const connectionKey = await targetKey(scope, serviceId, id, "");
    for (const base of bases) {
      if (base.state === "unavailable" || !base.capabilities.methods.includes("search")) continue;
      const value = await targetKey(scope, serviceId, id, base.id);
      targets.push({
        connectionId: id,
        baseId: base.id,
        limit: Math.min(
          maxHits,
          capabilities.limits?.maxSearchResults ?? maxHits,
          base.capabilities.limits?.maxSearchResults ?? maxHits,
        ),
        readable: base.capabilities.methods.includes("documents.get") && capabilities.methods.includes("documents.get"),
        option: {
          value,
          label: base.name,
          connectionKey,
          connectionName,
          providerId: provider,
          providerName: providerNames.get(provider) ?? provider,
          documentCount: base.documentCount,
          documentSelection: !!(
            capabilities.documentSearch &&
            base.capabilities.documentSearch &&
            capabilities.methods.includes("documents.list") &&
            base.capabilities.methods.includes("documents.list")
          ),
          description: base.description ?? "",
          isDefault: false,
        },
      });
    }
  }
  checkSession(client, signal);
  return { targets, notice: unavailable.length ? unavailable.length + " 个知识库连接暂时不可用" : undefined };
}

export async function knowledgeDirectory(): Promise<Directory> {
  const signal = AbortSignal.timeout(3500);
  try {
    const client = await getKnowledgeClient(signal);
    return await loadDirectory(client, signal);
  } catch {
    const { service } = knowledgeConnection.getSnapshot();
    return { targets: [], notice: service?.settings.mode === "disabled" ? "尚未配置知识库服务" : "知识库服务暂不可用" };
  }
}

export async function listKnowledgeDocuments(
  collectionId: string,
  page: Promise<Directory>,
): Promise<ChatKnowledgeDocument[]> {
  const signal = AbortSignal.timeout(8000);
  const directory = await waitForShared(page, signal);
  const target = directory.targets.find((entry) => entry.option.value === collectionId);
  if (!target?.option.documentSelection) throw new Error("当前知识库不支持按文档选择");
  const client = await getKnowledgeClient(signal);
  const scope = checkSession(client, signal);
  return useConnection(client, target.connectionId, signal, async (kb) => {
    const { serviceId, capabilities } = await kb.service.describe({ signal });
    if (
      !capabilities.documentSearch ||
      !capabilities.methods.includes("documents.list") ||
      (await targetKey(scope, serviceId, target.connectionId, target.baseId)) !== collectionId
    )
      throw new Error("知识库连接已更改");
    const docs = new Map<string, ChatKnowledgeDocument>();
    const seen = new Set<string>();
    let cursor: string | null = null;
    do {
      const page = await kb.documents.list(
        { knowledgeBaseId: target.baseId, ...(cursor ? { cursor } : {}) },
        { signal },
      );
      for (const { id, title, state, knowledgeBaseId } of page.items) {
        if (knowledgeBaseId !== target.baseId) throw new Error("文档不属于当前知识库");
        docs.set(id, { id, title, state });
      }
      cursor = page.nextCursor;
      if (cursor && seen.has(cursor)) throw new Error("文档分页异常");
      if (cursor) seen.add(cursor);
    } while (cursor);
    return [...docs.values()];
  });
}

function citation(
  hit: KnowledgeSearchHit,
  target: Target,
  select: ReturnType<typeof createExcerptSelector>,
): KnowledgeCitation {
  const { page, section } = hit.location ?? {};
  const { text, lines, characters, focus } = select(hit);
  const location = [
    page && "第 " + page + " 页",
    section?.join(" / "),
    lines && "第 " + lines.start + "–" + lines.end + " 行",
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    target: target.option.value,
    library: target.option.connectionName + " / " + target.option.label,
    title: hit.title.slice(0, 300),
    text,
    location: location.slice(0, 400),
    ...(target.readable && hit.documentId && hit.documentRevision && characters
      ? {
          document: {
            id: hit.documentId,
            revision: hit.documentRevision,
            ...characters,
            ...(focus ? { focus } : {}),
          },
        }
      : {}),
  };
}

export async function retrieveKnowledge(
  page: Promise<Directory>,
  ids: string[],
  query: string,
  cancel: AbortSignal,
  scopes: Record<string, string[]> = {},
): Promise<ChatKnowledge | undefined> {
  if (!ids.length || !query.trim()) return;
  cancel.throwIfAborted();
  const unavailable: ChatKnowledge = { citations: [], notice: "本轮未能检索所选知识库" };
  const signal = AbortSignal.any([cancel, AbortSignal.timeout(retrievalTimeoutMs)]);
  try {
    const directory = await waitForShared(page, signal);
    const wanted = new Set(ids);
    const targets = directory.targets.filter((t) => wanted.has(t.option.value));
    if (!targets.length) return unavailable;
    const client = await getKnowledgeClient(signal);
    const scope = checkSession(client, signal);
    const groups = new Map<string, Target[]>();
    const batches: Target[][] = [];
    for (const t of targets) {
      // A document ID is local to one base. Never combine its query with a whole-base search.
      if (Object.prototype.hasOwnProperty.call(scopes, t.option.value)) {
        batches.push([t]);
        continue;
      }
      const group = groups.get(t.connectionId) ?? [];
      group.push(t);
      groups.set(t.connectionId, group);
    }
    // The built-in service accepts at most 64 base IDs per request.
    for (const group of groups.values()) {
      for (let i = 0; i < group.length; i += 64) batches.push(group.slice(i, i + 64));
    }
    const text = Array.from(query.trim().slice(0, 16385)).slice(0, 8192).join("");
    const rows = await settle(batches, (group) =>
      useConnection(client, group[0].connectionId, signal, async (kb) => {
        const { serviceId, capabilities } = await kb.service.describe({ signal });
        const keys = await Promise.all(group.map((t) => targetKey(scope, serviceId, t.connectionId, t.baseId)));
        if (!capabilities.methods.includes("search") || keys.some((k, i) => k !== group[i].option.value))
          throw new Error("知识库连接已更改");
        const documents = scopes[group[0].option.value];
        if (documents && (!documents.length || !capabilities.documentSearch || !group[0].option.documentSelection))
          throw new Error("无法按所选文档检索");
        checkSession(client, signal);
        const result = await kb.search(
          {
            knowledgeBaseIds: group.map((t) => t.baseId),
            ...(documents ? { documentIds: [...new Set(documents)] } : {}),
            query: text,
            limit: Math.min(...group.map((t) => t.limit), capabilities.limits?.maxSearchResults ?? maxHits),
            allowPartial: true,
          },
          { signal },
        );
        return {
          partial: result.diagnostics.status === "partial" || result.diagnostics.warnings.length > 0,
          hits: result.hits.map((hit) => {
            const target = group.find((t) => t.baseId === hit.knowledgeBaseId);
            if (!target || (documents && (!hit.documentId || !documents.includes(hit.documentId))))
              throw new Error("检索结果超出所选范围");
            return { hit, target };
          }),
        };
      }),
    );
    checkSession(client, cancel);
    if (!rows.some(Boolean)) return unavailable;
    // Scores from different providers do not share a scale. Interleave by rank.
    const citations: KnowledgeCitation[] = [];
    const select = createExcerptSelector(text);
    for (let rank = 0; rank < maxHits; rank++) {
      for (const row of rows) {
        if (citations.length >= maxHits) break;
        const item = row?.hits[rank];
        if (!item) continue;
        const ref = citation(item.hit, item.target, select);
        if (!ref.text) continue;
        // Adjacent chunks can point at the same paragraph after narrowing.
        const doc = ref.document;
        if (
          doc &&
          citations.some((other) => {
            const prev = other.document;
            if (other.target !== ref.target || prev?.id !== doc.id || prev.revision !== doc.revision) return false;
            const a = prev.focus ?? prev,
              b = doc.focus ?? doc;
            return a.start === b.start && a.end === b.end;
          })
        )
          continue;
        citations.push(ref);
      }
    }
    const partial = targets.length < wanted.size || rows.some((row) => !row || row.partial);
    const notice = partial
      ? "部分知识库不可用或检索已降级"
      : !citations.length
        ? "本轮未找到相关知识库片段"
        : undefined;
    return { citations, notice };
  } catch {
    cancel.throwIfAborted();
    return unavailable;
  }
}

export async function loadCitation(ref: KnowledgeCitation, signal: AbortSignal, page: Promise<Directory>) {
  const target = (await waitForShared(page, signal)).targets.find((t) => t.option.value === ref.target);
  const doc = ref.document;
  if (!target?.readable || !doc) throw new Error("原文不可用");
  const client = await getKnowledgeClient(signal);
  return useConnection(client, target.connectionId, signal, async (kb) => {
    const scope = checkSession(client, signal);
    const { serviceId, capabilities } = await kb.service.describe({ signal });
    if (
      !capabilities.methods.includes("documents.get") ||
      (await targetKey(scope, serviceId, target.connectionId, target.baseId)) !== ref.target
    )
      throw new Error("来源已变化");
    const document = await kb.documents.get({ knowledgeBaseId: target.baseId, documentId: doc.id }, { signal });
    const evidence = focusedEvidence(
      {
        id: "reference",
        knowledgeBaseId: target.baseId,
        documentId: doc.id,
        documentRevision: doc.revision,
        text: ref.text,
        title: ref.title,
        location: { characters: { start: doc.start, end: doc.end } },
      },
      doc.focus,
    );
    return { document, evidence };
  });
}
