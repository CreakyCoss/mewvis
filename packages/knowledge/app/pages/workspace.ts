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
  | { kind: "edit-base"; base: KnowledgeBase }
  | {
      kind: "import";
      created?: boolean;
      base: KnowledgeBase;
      replace?: KnowledgeDocument;
      files?: readonly File[];
      text?: string;
    }
  | { kind: "search" }
  | {
      kind: "confirm";
      title: string;
      description: string;
      action: () => Promise<void>;
      destructive?: boolean;
    };

export function useKnowledgeWorkspace(props: WorkspaceProps) {
  const { client, connectionId, initialBaseId, onCatalogChange } = props;
  const catalogOnly = !!onCatalogChange;
  const importOnOpen = useRef(props.importOnOpen);
  const [original, setOriginal] = useState<OriginalFile>();
  const [view, setView] = useState<KnowledgeView>("workspace");
  // Management overlays the current reader. Only opening a base changes that selection.
  const [managing, setManaging] = useState(false);

  const discover = useRef(props.discover);
  const [baseId, setBaseId] = useState(initialBaseId ?? "");
  const [documentId, setDocumentId] = useState("");
  const [basesVersion, setBasesVersion] = useState(0);
  const [contentVersion, setContentVersion] = useState(0);
  const [connectionVersion, setConnectionVersion] = useState(0);
  const [sidebar, setSidebar] = useState(true);
  const [dialog, setDialog] = useState<KnowledgeDialog>();
  const [notice, setNotice] = useState<{
    text: string;
    tone: "success" | "error" | "warning";
  }>();
  const [activeJob, setActiveJob] = useState<{
    job: KnowledgeJob;
    target: KnowledgeBase | undefined;
  }>();
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [mode, setMode] = useState<KnowledgeSearchMode>("auto");
  const [result, setResult] = useState<KnowledgeSearchResult>();
  const [sourceFilter, setSourceFilter] = useState("*");
  const [searchError, setSearchError] = useState("");
  const [searching, setSearching] = useState(false);
  const [evidence, setEvidence] = useState<KnowledgeSearchHit>();
  const searchController = useRef<AbortController | undefined>(undefined);
  const refreshBases = useCallback(() => {
    setBasesVersion((value) => value + 1);
    onCatalogChange?.();
  }, [onCatalogChange]);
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
      (signal: AbortSignal) => client.service.describe({ signal }),
      [client],
    ),
    connectionVersion,
  );
  const description = connection.data;
  const baseLoader = useCallback(
    (input: Parameters<typeof client.bases.list>[0], signal: AbortSignal) =>
      client.bases.list(input, { signal }),
    [client],
  );
  const pages = usePages(
    !catalogOnly && description?.capabilities.methods.includes("bases.list")
      ? baseLoader
      : undefined,
    basesVersion,
    description?.capabilities.limits?.maxPageSize,
    { preservePages: true },
  );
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
      [client, baseId, baseIsListed, description, basesVersion],
    ),
  );
  const base =
    listedBase ??
    (selectedBase.data?.id === baseId ? selectedBase.data : undefined);
  useEffect(() => {
    if (!importOnOpen.current || !base || base.id !== initialBaseId) return;
    importOnOpen.current = false;
    if (importModes(base.capabilities).available)
      setDialog({ kind: "import", base, created: true });
  }, [base, initialBaseId]);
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
    contentVersion,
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
    contentVersion,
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
    contentVersion,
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
    contentVersion + jobVersion,
    base?.capabilities.limits?.maxPageSize,
  );

  useEffect(() => {
    setBaseId(initialBaseId ?? "");
    setQuery("");
    setDocumentId("");
    setActiveJob(undefined);
    setNotice(undefined);
    setDialog(undefined);
  }, [client, initialBaseId]);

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
    setSubmitted("");
    setSearchError("");
    setSourceFilter("*");
    setEvidence(undefined);
    setDocumentId("");
    setMode("auto");
    setQuery("");
    setSearching(false);
  }, [client, baseId]);
  useEffect(() => {
    if (catalogOnly || !bases.items.length || bases.pending) return;
    if (!baseId) {
      if (discover.current) setManaging(true);
      discover.current = false;
      let saved: string | null = null;
      try {
        saved = localStorage.getItem(
          `knowledge:${description?.serviceId}:${connectionId}:base`,
        );
      } catch {
        /* preferences are optional */
      }
      setBaseId(
        saved &&
          (bases.hasMore || bases.items.some((item) => item.id === saved))
          ? saved
          : bases.items[0]!.id,
      );
    }
  }, [
    bases.items,
    bases.hasMore,
    bases.pending,
    baseId,
    description,
    catalogOnly,
    connectionId,
  ]);
  // Some providers expose only paginated listing. An explicit cross-connection
  // selection can refer to a later page even if bases.get is unavailable.
  useEffect(() => {
    if (
      !baseId ||
      baseIsListed ||
      !description ||
      description.capabilities.methods.includes("bases.get") ||
      bases.pending ||
      bases.error ||
      !bases.items.length
    )
      return;
    if (bases.hasMore) void bases.more();
    else setBaseId(bases.items[0]!.id);
  }, [
    description,
    baseIsListed,
    baseId,
    bases.pending,
    bases.error,
    bases.items,
    bases.hasMore,
    bases.more,
  ]);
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

  const reportJob = useCallback(
    (job: KnowledgeJob, target: KnowledgeBase | undefined) => {
      const running = activeStates.has(job.state);
      setActiveJob(running ? { job, target } : undefined);
      refreshBases();
      if (job.knowledgeBaseId === baseId)
        setContentVersion((value) => value + 1);
      if (
        job.kind === "delete-base" &&
        job.state === "succeeded" &&
        baseId === job.knowledgeBaseId
      ) {
        setBaseId("");
        setDocumentId("");
      }
      const name = target ? `「${target.name}」` : "";
      setNotice({
        text: running
          ? `${name}${kindLabels[job.kind]}任务已提交`
          : `${name}${kindLabels[job.kind]}${jobLabels[job.state]}`,
        tone: ["failed", "partially_succeeded"].includes(job.state)
          ? "warning"
          : "success",
      });
    },
    [refreshBases, baseId],
  );

  useEffect(() => {
    if (!activeJob || !can("jobs.get", activeJob.target)) return;
    const { job: pending, target } = activeJob;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const job = await client.jobs.get(
          { knowledgeBaseId: pending.knowledgeBaseId, jobId: pending.id },
          { signal: controller.signal },
        );
        if (controller.signal.aborted) return;
        if (activeStates.has(job.state)) timer = setTimeout(poll, 650);
        else reportJob(job, target);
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
  }, [activeJob, client, reportJob, fail, can]);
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

  const selectBase = useCallback((id: string) => {
    setBaseId(id);
    setManaging(false);
    setView("workspace");
  }, []);
  useEffect(() => {
    if (!description || !base) return;
    try {
      localStorage.setItem(
        `knowledge:${description.serviceId}:${connectionId}:base`,
        base.id,
      );
    } catch {
      /* optional */
    }
  }, [description, connectionId, base]);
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
      const target =
        (dialog?.kind === "import" && dialog.base.id === job.knowledgeBaseId
          ? dialog.base
          : undefined) ??
        bases.items.find((item) => item.id === job.knowledgeBaseId) ??
        (base?.id === job.knowledgeBaseId ? base : undefined);
      reportJob(job, target);
      setDialog(undefined);
    },
    [reportJob, bases.items, base, dialog],
  );
  const run = useCallback(
    async (action: () => Promise<void>) => {
      if (busy) return;
      setBusy(true);
      try {
        await action();
      } catch (error) {
        // The open dialog displays its own validation and submission errors.
        if (
          !dialog ||
          (error instanceof KnowledgeError && error.code === "UNAUTHENTICATED")
        )
          fail(error);
        throw error;
      } finally {
        setBusy(false);
      }
    },
    [busy, dialog, fail],
  );
  useEffect(() => {
    if (notice?.tone !== "success") return;
    const timer = setTimeout(() => setNotice(undefined), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  const resetSearch = useCallback(() => {
    searchController.current?.abort();
    setQuery("");
    setResult(undefined);
    setSubmitted("");
    setSearchError("");
    setSourceFilter("*");
    setSearching(false);
    setEvidence(undefined);
  }, []);
  const search = useCallback(
    async (term = query) => {
      if (!base || !term.trim() || !can("search")) return;
      searchController.current?.abort();
      const controller = new AbortController();
      searchController.current = controller;
      setQuery(term);
      setSubmitted(term.trim());
      setSearchError("");
      setSourceFilter("*");
      setSearching(true);
      setResult(undefined);
      setEvidence(undefined);
      try {
        const value = await client.search(
          {
            knowledgeBaseIds: [base.id],
            query: term.trim(),
            ...(mode !== "auto" && base.capabilities.searchModes.includes(mode)
              ? { mode }
              : {}),
            limit: Math.min(
              20,
              base.capabilities.limits?.maxSearchResults ?? 20,
            ),
          },
          { signal: controller.signal },
        );
        if (!controller.signal.aborted) setResult(value);
      } catch (error) {
        if (!controller.signal.aborted) {
          if (
            error instanceof KnowledgeError &&
            error.code === "UNAUTHENTICATED"
          )
            fail(error);
          setSearchError(errorText(error));
        }
      } finally {
        if (!controller.signal.aborted) setSearching(false);
      }
    },
    [base, query, mode, can, client, fail],
  );
  const locate = useCallback(
    (target: KnowledgeSearchHit | string) => {
      const id = typeof target === "string" ? target : target.documentId;
      if (!id || !can("documents.get")) return;
      // Selecting the same excerpt again should scroll back to it.
      setEvidence(typeof target === "string" ? undefined : { ...target });
      setDocumentId(id);
    },
    [can],
  );
  return {
    client,
    serviceLabel: props.serviceLabel,
    connectionId,
    basesVersion,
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
    managing,
    manageBases() {
      if (notice?.tone === "success") setNotice(undefined);
      setManaging(true);
    },
    closeManager: () => setManaging(false),

    baseId,
    selectBase,
    base,
    basePending: !base && selectedBase.pending,
    baseError: selectedBase.error,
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
    refreshBases,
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
    submitted,
    sourceFilter,
    setSourceFilter,
    searchError,
    resetSearch,
    search,
    evidence,
    locate,
    importDocuments: (
      input: KnowledgeInput<"documents.import">,
      options?: KnowledgeMutationOptions,
    ) =>
      run(async () => {
        accepted(await client.documents.import(input, options));
      }),
    canImport: (target = base, replacement?: KnowledgeDocument) =>
      importModes(target?.capabilities, replacement).available,
    importFiles: (
      input: KnowledgeInput<"documents.importFiles">,
      options?: KnowledgeMutationOptions,
    ) =>
      run(async () => {
        accepted(await client.documents.importFiles(input, options));
      }),
    globalCan: (method: string) =>
      Boolean(description?.capabilities.methods.includes(method)),
    // A saved profile can point at a new data directory or remote service
    // while retaining the same connection ID. Never show the old hits there.
    reloadProfile() {
      resetSearch();
      setMode("auto");
      setActiveJob(undefined);
      setDocumentId("");
      setView("workspace");
      setNotice(undefined);
      setConnectionVersion((value) => value + 1);
      refreshBases();
    },
    recheck: () => setConnectionVersion((value) => value + 1),
  };
}
export type KnowledgeWorkspace = ReturnType<typeof useKnowledgeWorkspace>;
