import { availableBase, importModes } from "../components/capabilities.js";
import { useMemo, useState, useEffect, useCallback, useRef } from "react";
import {
  KnowledgeError,
  type OriginalFile,
  type KnowledgeAttachmentReference,
  type KnowledgeBase,
  type KnowledgeDocument,
  type KnowledgeSearchHit,
  type KnowledgeSearchResult,
  type KnowledgeSearchMode,
  type KnowledgeJob,
  type KnowledgeInput,
  type KnowledgeMutationOptions,
} from "@mewvis/knowledge-sdk";
import type { WorkspaceProps, KnowledgeView } from "./types.js";
import { downloadOriginal } from "../components/original-file.js";
import { useLoad, usePages } from "../components/resources.js";
import {
  activeStates,
  errorText,
  jobLabels,
  kindLabels,
} from "../components/helpers.js";

export type KnowledgeDialog =
  | { kind: "create-base" }
  | { kind: "edit-base"; base: KnowledgeBase }
  | { kind: "import"; replace?: KnowledgeDocument }
  | { kind: "status" }
  | {
      kind: "confirm";
      title: string;
      description: string;
      action: () => Promise<void>;
      destructive?: boolean;
    };

export function useKnowledgeWorkspace(props: WorkspaceProps) {
  const { client } = props;
  const [original, setOriginal] = useState<OriginalFile>();
  const [view, setView] = useState<KnowledgeView>("workspace");
  const [baseId, setBaseId] = useState("");
  const [documentId, setDocumentId] = useState("");
  const [version, setVersion] = useState(0);
  const [probeVersion, setProbeVersion] = useState(0);
  const [sidebar, setSidebar] = useState(true);
  const [dialog, setDialog] = useState<KnowledgeDialog>();
  const [notice, setNotice] = useState<{
    text: string;
    tone: "success" | "error" | "warning";
  }>();
  const [activeJob, setActiveJob] = useState<KnowledgeJob>();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [mode, setMode] = useState<KnowledgeSearchMode>("auto");
  const [result, setResult] = useState<KnowledgeSearchResult>();
  const [searching, setSearching] = useState(false);
  const [evidence, setEvidence] = useState<KnowledgeSearchHit>();
  const searchController = useRef<AbortController | undefined>(undefined);
  const refresh = useCallback(() => setVersion((value) => value + 1), []);
  const fail = useCallback(
    (error: unknown) => {
      if (
        error instanceof KnowledgeError &&
        error.code === "UNAUTHENTICATED" &&
        props.onConnectionSettings
      )
        props.onConnectionSettings();
      else setNotice({ text: errorText(error), tone: "error" });
    },
    [props.onConnectionSettings],
  );
  const connection = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const [description, probe] = await Promise.all([
          client.service.describe({ signal }),
          client.service.probe({ signal }),
        ]);
        return { description, probe };
      },
      [client, probeVersion],
    ),
  );
  const baseLoader = useCallback(
    (input: Parameters<typeof client.bases.list>[0], signal: AbortSignal) =>
      client.bases.list(input, { signal }),
    [client],
  );
  const pages = usePages(
    connection.data?.description.capabilities.methods.includes("bases.list")
      ? baseLoader
      : undefined,
    version,
    connection.data?.description.capabilities.limits?.maxPageSize,
  );
  const description = connection.data?.description;
  const bases = {
    ...pages,
    items: useMemo(
      () =>
        description
          ? pages.items.map((item) =>
              availableBase(item, description.capabilities),
            )
          : [],
      [description, pages.items],
    ),
  };
  const listedBase = bases.items.find((item) => item.id === baseId);
  const baseIsListed = Boolean(listedBase);
  const selectedBase = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (
          !baseId ||
          baseIsListed ||
          !description?.capabilities.methods.includes("bases.get")
        )
          return undefined;
        return availableBase(
          await client.bases.get({ knowledgeBaseId: baseId }, { signal }),
          description.capabilities,
        );
      },
      [client, baseId, baseIsListed, description, version],
    ),
  );
  const base =
    listedBase ??
    (selectedBase.data?.id === baseId ? selectedBase.data : undefined);
  const can = useCallback(
    (method: string, target = base) =>
      Boolean(
        description?.capabilities.methods.includes(method) &&
        (!target || target.capabilities.methods.includes(method)),
      ),
    [description, base],
  );
  const docLoader = useCallback(
    (input: { cursor?: string; limit?: number }, signal: AbortSignal) =>
      client.documents.list({ ...input, knowledgeBaseId: baseId }, { signal }),
    [client, baseId],
  );
  const documents = usePages(
    base && can("documents.list") ? docLoader : undefined,
    version,
    base?.capabilities.limits?.maxPageSize,
  );
  const canReadDocument = !!base && can("documents.get");
  const documentState = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        if (!baseId || !documentId || !canReadDocument) return undefined;
        return client.documents.get(
          { knowledgeBaseId: baseId, documentId },
          { signal },
        );
      },
      [client, baseId, documentId, canReadDocument],
    ),
    version,
  );
  const chunkLoader = useCallback(
    (input: { cursor?: string; limit?: number }, signal: AbortSignal) =>
      client.chunks.list(
        { ...input, knowledgeBaseId: baseId, documentId },
        { signal },
      ),
    [client, baseId, documentId],
  );
  const chunks = usePages(
    base && documentId && can("chunks.list") ? chunkLoader : undefined,
    version,
    base?.capabilities.limits?.maxPageSize,
  );
  const [jobVersion, setJobVersion] = useState(0);
  const refreshJobs = useCallback(
    () => setJobVersion((version) => version + 1),
    [],
  );
  const jobLoader = useCallback(
    (input: { cursor?: string; limit?: number }, signal: AbortSignal) =>
      client.jobs.list({ ...input, knowledgeBaseId: baseId }, { signal }),
    [client, baseId],
  );
  const jobs = usePages(
    base && can("jobs.list") ? jobLoader : undefined,
    version + jobVersion,
    base?.capabilities.limits?.maxPageSize,
  );

  useEffect(() => {
    setBaseId("");
    setQuery("");
    setDocumentId("");
    setActiveJob(undefined);
    setNotice(undefined);
    setDialog(undefined);
  }, [client]);

  useEffect(() => {
    if (connection.error) fail(connection.error);
  }, [connection.error, fail]);
  useEffect(() => {
    if (
      selectedBase.error &&
      selectedBase.error instanceof KnowledgeError &&
      ["NOT_FOUND", "PERMISSION_DENIED"].includes(selectedBase.error.code)
    ) {
      setBaseId(bases.items[0]?.id ?? "");
      return;
    }
    if (selectedBase.error) fail(selectedBase.error);
  }, [selectedBase.error, bases.items, fail]);
  useEffect(() => {
    for (const error of [
      bases.error,
      documents.error,
      documentState.error,
      chunks.error,
      jobs.error,
    ])
      if (error) fail(error);
  }, [
    bases.error,
    documents.error,
    documentState.error,
    chunks.error,
    jobs.error,
    fail,
  ]);
  useEffect(() => {
    searchController.current?.abort();
    setResult(undefined);
    setEvidence(undefined);
    setDocumentId("");
    setMode("auto");
    setQuery("");
    setSearching(false);
  }, [client, baseId]);
  useEffect(() => {
    if (!bases.items.length || bases.pending) return;
    if (!baseId) {
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(
          `knowledge:${description?.serviceId}:base`,
        );
      } catch {
        /* preferences are optional */
      }
      setBaseId(
        saved &&
          ((bases.hasMore &&
            description?.capabilities.methods.includes("bases.get")) ||
            bases.items.some((item) => item.id === saved))
          ? saved
          : bases.items[0]!.id,
      );
    }
  }, [bases.items, bases.hasMore, bases.pending, baseId, description]);
  useEffect(() => {
    if (!can("documents.list") || !canReadDocument) return;
    if (
      documents.items.length &&
      (!documentId ||
        (!documents.pending &&
          !documents.hasMore &&
          !documents.items.some((item) => item.id === documentId)))
    )
      setDocumentId(documents.items[0]!.id);
    else if (
      !documents.pending &&
      !documents.hasMore &&
      !documents.items.length
    )
      setDocumentId("");
  }, [
    documents.items,
    documents.pending,
    documents.hasMore,
    documentId,
    can,
    canReadDocument,
  ]);
  useEffect(() => {
    if (!description) return;
    try {
      setSidebar(
        localStorage.getItem(`knowledge:${description.serviceId}:sidebar`) !==
          "false",
      );
    } catch {
      /* optional */
    }
  }, [description?.serviceId]);
  useEffect(() => () => searchController.current?.abort(), [client]);

  useEffect(() => {
    if (
      !activeJob ||
      !activeStates.has(activeJob.state) ||
      !can(
        "jobs.get",
        bases.items.find((item) => item.id === activeJob.knowledgeBaseId) ??
          base,
      )
    )
      return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const job = await client.jobs.get(
          { knowledgeBaseId: activeJob.knowledgeBaseId, jobId: activeJob.id },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (activeStates.has(job.state)) timer = setTimeout(poll, 650);
        else {
          setActiveJob(job);
          refresh();
          if (
            job.kind === "delete-base" &&
            job.state === "succeeded" &&
            baseId === job.knowledgeBaseId
          ) {
            setBaseId("");
            setDocumentId("");
          }
          setNotice({
            tone: ["failed", "partially_succeeded"].includes(job.state)
              ? "warning"
              : "success",
            text: `${kindLabels[job.kind]}：${jobLabels[job.state]}。${can("jobs.list") ? "可在任务中查看详情。" : ""}`,
          });
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setActiveJob(undefined);
          fail(error);
        }
      }
    };
    timer = setTimeout(poll, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeJob?.id,
    activeJob?.state,
    client,
    refresh,
    fail,
    baseId,
    description,
    can,
    bases.items,
    base,
  ]);
  useEffect(() => {
    if (view === "tasks") refreshJobs();
  }, [view, refreshJobs]);
  useEffect(() => {
    if (
      jobs.pending ||
      jobs.error ||
      !jobs.items.some((job) => activeStates.has(job.state))
    )
      return;
    const timer = setTimeout(refreshJobs, 1500);
    return () => clearTimeout(timer);
  }, [jobs.items, jobs.pending, jobs.error, refreshJobs]);

  const selectBase = useCallback(
    (id: string) => {
      setBaseId(id);
      setView("workspace");
      try {
        localStorage.setItem(`knowledge:${description?.serviceId}:base`, id);
      } catch {
        /* optional */
      }
    },
    [description?.serviceId],
  );
  const toggleSidebar = useCallback(() => {
    setSidebar((old) => {
      try {
        localStorage.setItem(
          `knowledge:${description?.serviceId}:sidebar`,
          String(!old),
        );
      } catch {
        /* optional */
      }
      return !old;
    });
  }, [description?.serviceId]);
  const mutationOptions = useCallback(
    (target = base): KnowledgeMutationOptions =>
      (target?.capabilities.idempotency ??
      description?.capabilities.idempotency)
        ? { idempotencyKey: crypto.randomUUID() }
        : {},
    [description?.capabilities.idempotency, base],
  );
  const accepted = useCallback(
    (job: KnowledgeJob) => {
      setActiveJob(job);
      refresh();
      setDialog(undefined);
      setNotice({
        text: activeStates.has(job.state)
          ? `${kindLabels[job.kind]}任务已提交。`
          : `${kindLabels[job.kind]}：${jobLabels[job.state]}。`,
        tone: ["failed", "partially_succeeded"].includes(job.state)
          ? "warning"
          : "success",
      });
    },
    [refresh],
  );
  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (busy) return;
      setBusy(true);
      try {
        await action();
      } catch (error) {
        fail(error);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [busy, fail],
  );
  useEffect(() => {
    if (notice?.tone !== "success") return;
    const timer = setTimeout(() => setNotice(undefined), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const search = useCallback(async () => {
    if (!base || !query.trim() || !can("search")) return;
    searchController.current?.abort();
    const controller = new AbortController();
    searchController.current = controller;
    setSearching(true);
    setResult(undefined);
    setEvidence(undefined);
    try {
      const value = await client.search(
        {
          knowledgeBaseIds: [base.id],
          query: query.trim(),
          ...(mode !== "auto" && base.capabilities.searchModes.includes(mode)
            ? { mode }
            : {}),
          limit: Math.min(20, base.capabilities.limits?.maxSearchResults ?? 20),
        },
        { signal: controller.signal },
      );
      if (!controller.signal.aborted) setResult(value);
    } catch (error) {
      if (!controller.signal.aborted) fail(error);
    } finally {
      if (!controller.signal.aborted) setSearching(false);
    }
  }, [base, query, mode, can, client, fail]);
  const locate = useCallback(
    (hit: KnowledgeSearchHit) => {
      setEvidence(hit);
      if (hit.documentId && can("documents.get")) setDocumentId(hit.documentId);
    },
    [can],
  );
  const importDocuments = useCallback(
    async (
      input: KnowledgeInput<"documents.import">,
      options?: KnowledgeMutationOptions,
    ) => {
      await run(async () => {
        const job = await client.documents.import(
          input,
          options ?? mutationOptions(),
        );
        selectBase(input.knowledgeBaseId);
        accepted(job);
      });
    },
    [run, accepted, client, mutationOptions, selectBase],
  );

  return {
    client,
    original,
    closeOriginal: () => setOriginal(undefined),
    async openAttachment(ref: KnowledgeAttachmentReference) {
      setOriginal(await client.attachments.download(ref));
    },
    async downloadAttachment(ref: KnowledgeAttachmentReference) {
      downloadOriginal(await client.attachments.download(ref));
    },
    view,
    setView,
    baseId,
    selectBase,
    base,
    basePending: !base && selectedBase.pending,
    bases,
    description,
    connection,
    documents,
    documentId,
    setDocumentId,
    document:
      canReadDocument &&
      documentState.data?.knowledgeBaseId === baseId &&
      documentState.data.id === documentId
        ? documentState.data
        : undefined,
    documentPending: documentState.pending,
    chunks,
    jobs,
    refreshJobs,
    version,
    refresh,
    can,
    showReader: Boolean(
      (can("documents.list") || documentId) && can("documents.get"),
    ),
    sidebar,
    toggleSidebar,
    dialog,
    setDialog,
    notice,
    setNotice,
    busy,
    run,
    fail,
    accepted,
    mutationOptions,
    query,
    setQuery,
    mode,
    setMode,
    result,
    searching,
    search,
    evidence,
    locate,
    importDocuments,
    canImport: (target = base, replacement?: KnowledgeDocument) =>
      importModes(target?.capabilities, replacement).available,
    importFiles: (
      input: KnowledgeInput<"documents.importFiles">,
      options?: KnowledgeMutationOptions,
    ) =>
      run(async () => {
        const job = await client.documents.importFiles(input, options);
        selectBase(input.knowledgeBaseId);
        accepted(job);
      }),
    globalCan: (method: string) =>
      Boolean(description?.capabilities.methods.includes(method)),
    recheck: () => setProbeVersion((value) => value + 1),
  };
}
export type KnowledgeWorkspace = ReturnType<typeof useKnowledgeWorkspace>;
