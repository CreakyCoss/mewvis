import {
  BookOpen,
  ArrowUpRight,
  ListFilter,
  BookOpenText,
  Plus,
  Search,
  Settings2,
  X,
  CircleAlert,
  Cloud,
  HardDrive,
  MoreHorizontal,
  Pencil,
  RefreshCw,
  Trash2,
  Upload,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "design-system/components/ui/dropdown-menu";
import type {
  KnowledgeBase,
  ConnectionProfile,
  KnowledgeCatalog,
  CatalogConnection,
  KnowledgeBaseCreateInput,
} from "@mewvis/knowledge-sdk";
import { KnowledgeBaseDialog } from "../components/dialogs.js";
import { availableBase, importModes } from "../components/capabilities.js";
import { baseLabels, directoryKey } from "../components/helpers.js";
import { useState, useCallback, useEffect, useRef } from "react";
import { Input } from "design-system/components/ui/input";
import {
  KnowledgeDialog,
  KnowledgeSelect,
  KnowledgeMenu,
} from "../components/layers.js";
import { useLoad } from "../components/resources.js";
import { ConnectionList } from "../components/connection-list.js";
import { Connections } from "../components/connections.js";
import { Notice, WorkspaceDialogs } from "../components/actions.js";
import { useKnowledgeWorkspace, type KnowledgeWorkspace } from "./workspace.js";
import {
  connectionError,
  type ProviderConnections,
} from "../hooks/use-provider-connections.js";

type Source = KnowledgeCatalog["connections"][number];
type Action = (workspace: KnowledgeWorkspace) => void;
type Dispatch = (action: Action) => void;

function BaseActions({
  dispatch,
  base,
}: {
  dispatch: Dispatch;
  base: KnowledgeBase;
}) {
  const allowed = (method: string) =>
    base.capabilities.methods.includes(method);
  if (!["bases.update", "bases.reindex", "bases.delete"].some(allowed))
    return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`${base.name}的更多操作`}
        >
          <MoreHorizontal size={18} />
        </Button>
      </DropdownMenuTrigger>
      <KnowledgeMenu>
        {allowed("bases.update") && (
          <DropdownMenuItem
            onSelect={() =>
              dispatch((w) => w.setDialog({ kind: "edit-base", base }))
            }
          >
            <Pencil />
            编辑信息
          </DropdownMenuItem>
        )}
        {allowed("bases.reindex") && (
          <DropdownMenuItem
            onSelect={() =>
              dispatch((w) =>
                w.setDialog({
                  kind: "confirm",
                  title: "重建知识库索引",
                  description: `将根据「${base.name}」已保存的正文重建全部索引。完成前继续使用现有索引。`,
                  action: async () =>
                    w.accepted(
                      await w.client.bases.reindex(
                        { knowledgeBaseId: base.id },
                        w.mutationOptions(base),
                      ),
                    ),
                }),
              )
            }
          >
            <RefreshCw />
            重建索引
          </DropdownMenuItem>
        )}
        {allowed("bases.delete") &&
          (allowed("bases.update") || allowed("bases.reindex")) && (
            <DropdownMenuSeparator />
          )}
        {allowed("bases.delete") && (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() =>
              dispatch((w) =>
                w.setDialog({
                  kind: "confirm",
                  title: "删除知识库",
                  description: `将删除「${base.name}」中的全部文档、片段和索引，此操作无法撤销。用户的源文件不会被删除。`,
                  destructive: true,
                  action: async () =>
                    w.accepted(
                      await w.client.bases.delete(
                        { knowledgeBaseId: base.id },
                        w.mutationOptions(base),
                      ),
                    ),
                }),
              )
            }
          >
            <Trash2 />
            删除知识库
          </DropdownMenuItem>
        )}
      </KnowledgeMenu>
    </DropdownMenu>
  );
}

function matches(base: KnowledgeBase, filter: string) {
  return [base.name, base.description].some((value) =>
    value?.toLowerCase().includes(filter.trim().toLowerCase()),
  );
}

function Filter({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  return (
    <div className="knowledge-filter">
      <Search size={16} />
      <Input
        aria-label="搜索知识库"
        placeholder="搜索知识库名称或描述"
        value={value}
        onChange={(event) => change(event.target.value)}
      />
      {value && (
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="清空搜索"
          onClick={(event) => {
            event.currentTarget.parentElement?.querySelector("input")?.focus();
            change("");
          }}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

function BaseRow({
  base,
  source,
  provider,
  local,
  current,
  onOpen,
  dispatch,
}: {
  base: KnowledgeBase;
  source: Source;
  provider: string;
  local: boolean;
  current: boolean;
  onOpen: () => void;
  dispatch: Dispatch;
}) {
  const methods = base.capabilities.methods;
  const limited =
    methods.includes("search") &&
    !methods.includes("documents.list") &&
    !methods.includes("documents.get");
  const details = [
    base.documentCount != null ? base.documentCount + " 份文档" : undefined,
    base.state !== "ready" ? baseLabels[base.state] : undefined,
    base.description,
  ]
    .filter(Boolean)
    .join(" · ");
  const Icon = current ? BookOpenText : BookOpen;
  const Place = local ? HardDrive : Cloud;
  const canImport = importModes(base.capabilities).available;
  return (
    <li className={"knowledge-base-row" + (current ? " is-current" : "")}>
      <button
        type="button"
        className="knowledge-open-base"
        aria-label={`打开${base.name}`}
        onClick={onOpen}
      >
        <span className="knowledge-icon-tile">
          <Icon size={19} />
        </span>
        <span className="knowledge-base-info">
          <span>
            <strong title={base.name}>{base.name}</strong>
            {current && <span className="knowledge-badge">当前打开</span>}
          </span>
          {details && <small title={details}>{details}</small>}
        </span>
      </button>
      <div
        className="knowledge-base-source"
        title={source.name + " · " + provider}
      >
        <Place size={16} />
        <span>{source.name}</span>
        {provider !== source.name && <small>{provider}</small>}
      </div>
      <div className="knowledge-row-actions">
        {canImport ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`导入到${base.name}`}
            onClick={() =>
              dispatch((w) => w.setDialog({ kind: "import", base }))
            }
          >
            <Upload />
            <span>
              导入<span>文档</span>
            </span>
          </Button>
        ) : (
          limited && <span className="knowledge-search-only">仅检索</span>
        )}
        <BaseActions base={base} dispatch={dispatch} />
        {limited &&
          !canImport &&
          !methods.some((m) =>
            ["bases.delete", "bases.update", "bases.reindex"].includes(m),
          ) && (
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`检索${base.name}`}
              onClick={onOpen}
            >
              <ArrowUpRight />
            </Button>
          )}
      </div>
    </li>
  );
}

// Only borrow a client for an operation, never to browse or filter the list.
type BorrowedProps = {
  source: CatalogConnection;
  action: Action;
  refresh: () => void;
};
function BorrowedActions({
  connections,
  ...props
}: BorrowedProps & { connections: ProviderConnections }) {
  const { knowledge } = connections;
  const id = props.source.id;
  const state = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const client = await knowledge.open(id, { signal });
        const release = () => void client.close().catch(() => {});
        if (signal.aborted) release();
        else signal.addEventListener("abort", release, { once: true });
        return client;
      },
      [knowledge, id],
    ),
  );
  if (state.error)
    return (
      <p role="alert" className="knowledge-error">
        {connectionError(state.error)}
      </p>
    );
  if (!state.data) return <p role="status">正在连接…</p>;
  return <Operation {...props} client={state.data} />;
}
function Operation({
  source,
  action,
  refresh,
  client,
}: BorrowedProps & { client: KnowledgeWorkspace["client"] }) {
  const w = useKnowledgeWorkspace({
    client,
    connectionId: source.id,
    serviceLabel: source.name,
    onCatalogChange: refresh,
  });
  const applied = useRef<Action>(undefined);
  useEffect(() => {
    if (w.connection.data && applied.current !== action) {
      applied.current = action;
      action(w);
    }
  }, [w, action]);
  return (
    <>
      <Notice workspace={w} />
      <WorkspaceDialogs workspace={w} />
    </>
  );
}

export function KnowledgeManagerPage({
  workspace: w,
  connections: c,
}: {
  workspace: KnowledgeWorkspace;
  connections: ProviderConnections;
}) {
  const [scope, setScope] = useState("");
  const [filter, setFilter] = useState("");
  const [settings, setSettings] = useState(false);
  const [target, edit] = useState<ConnectionProfile | "local" | "remote">();
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [borrowed, borrow] =
    useState<Pick<BorrowedProps, "source" | "action">>();
  const [version, setVersion] = useState(0);
  const refresh = useCallback(() => setVersion((v) => v + 1), []);
  const { knowledge } = c;
  const catalog = useLoad(
    useCallback(
      (signal: AbortSignal) => knowledge.catalog.list({ signal }),
      [knowledge],
    ),
    version + w.basesVersion,
  );
  const sources = catalog.data?.connections ?? [];
  const unavailable = catalog.data?.unavailable ?? [];
  const profiles = [...sources, ...unavailable];
  const selected = profiles.some((p) => p.id === scope) ? scope : "";
  const descriptor = (source: CatalogConnection) =>
    c.providers.find((d) => d.id === source.provider);
  const label = (s: CatalogConnection) =>
    directoryKey(descriptor(s))
      ? "本地存储"
      : (descriptor(s)?.name ?? s.provider);
  const locations = sources
    .filter((s) => s.service.capabilities.methods.includes("bases.create"))
    .map((s) => ({
      id: s.id,
      label: s.name + " · " + label(s),
      canImport: importModes(s.service.capabilities).available,
    }));
  const defaultLocation =
    locations.find((l) => l.id === selected) ??
    locations.find((l) => l.id === w.connectionId) ??
    locations[0];
  const rows = sources.flatMap((source) =>
    selected && selected !== source.id
      ? []
      : source.bases
          .filter((b) => matches(b, filter))
          .map((b) => ({
            source,
            base: availableBase(b, source.service.capabilities),
          })),
  );
  function showSettings() {
    setError("");
    setSettings(true);
    void c.refreshProfiles().catch((e) => setError(connectionError(e)));
  }
  function dispatch(source: CatalogConnection, action: Action) {
    setError("");
    if (source.id === w.connectionId) {
      borrow(undefined);
      action(w);
    } else {
      w.setNotice(undefined);
      borrow({ source, action });
    }
  }
  async function open(source: Source, base: KnowledgeBase) {
    if (source.id === w.connectionId) {
      w.selectBase(base.id);
      return;
    }
    setPending(true);
    setError("");
    try {
      await c.select(source, false, { baseId: base.id });
    } catch (reason) {
      setError(connectionError(reason));
    } finally {
      setPending(false);
    }
  }
  async function create(
    input: KnowledgeBaseCreateInput,
    importAfter: boolean,
    id: string,
  ) {
    const source = sources.find((s) => s.id === id);
    if (!source) throw new Error("请重新选择保存位置。");
    setPending(true);
    try {
      const client =
        id === w.connectionId ? w.client : await knowledge.open(id);
      try {
        const caps = source.service.capabilities;
        const created = await client.bases.create(
          input,
          caps.idempotency ? { idempotencyKey: crypto.randomUUID() } : {},
        );
        const base = availableBase(created, caps);
        setCreating(false);
        if (selected && selected !== id) setScope("");
        if (!matches(base, filter)) setFilter("");
        if (id === w.connectionId) w.refreshBases();
        else refresh();
        dispatch(source, (owner) => {
          owner.setNotice({ tone: "success", text: `已创建「${base.name}」` });
          if (importAfter && owner.canImport(base))
            owner.setDialog({ kind: "import", base, created: true });
        });
      } finally {
        if (client !== w.client) await client.close();
      }
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <KnowledgeDialog
        title="知识库管理"
        className="knowledge-manager"
        busy={pending}
        onClose={w.closeManager}
      >
        <Button
          disabled={pending}
          className="knowledge-manage-sources"
          size="sm"
          variant="ghost"
          onClick={showSettings}
        >
          <Settings2 />
          管理连接
        </Button>
        <section
          className="knowledge-management"
          aria-label="管理知识库"
          inert={pending}
        >
          <div className="knowledge-catalog-tools">
            <Filter value={filter} change={setFilter} />
            {profiles.length > 1 && (
              <div className="knowledge-source-filter">
                <ListFilter size={16} />
                <KnowledgeSelect
                  label="按来源筛选"
                  value={selected || "*"}
                  onChange={(id) => setScope(id === "*" ? "" : id)}
                  options={[
                    { value: "*", label: "全部来源" },
                    ...profiles.map((p) => ({ value: p.id, label: p.name })),
                  ]}
                />
              </div>
            )}
            {defaultLocation && (
              <Button onClick={() => setCreating(true)}>
                <Plus />
                新建知识库
              </Button>
            )}
          </div>
          <Notice workspace={w} />
          {borrowed && (
            <BorrowedActions
              key={borrowed.source.id}
              {...borrowed}
              connections={c}
              refresh={refresh}
            />
          )}
          {error && (
            <p role="alert" className="knowledge-error">
              {error}
            </p>
          )}
          {catalog.error || unavailable.length ? (
            <div className="knowledge-catalog-warning" role="alert">
              <CircleAlert size={16} />
              {catalog.error
                ? connectionError(catalog.error)
                : unavailable.map((s) => s.name).join("、") + " 暂不可用"}
              <Button
                size="sm"
                variant="ghost"
                disabled={catalog.pending}
                onClick={refresh}
              >
                重试
              </Button>
            </div>
          ) : null}
          {!!rows.length && (
            <div className="knowledge-list-labels" aria-hidden="true">
              <span>知识库（{rows.length}）</span>
              <span>来源</span>
              <span>操作</span>
            </div>
          )}
          <div className="knowledge-catalog-scroll" aria-busy={catalog.pending}>
            <ul aria-label="知识库列表">
              {rows.map(({ source, base }) => (
                <BaseRow
                  key={JSON.stringify([source.id, base.id])}
                  source={source}
                  provider={label(source)}
                  local={!!directoryKey(descriptor(source))}
                  base={base}
                  current={source.id === w.connectionId && base.id === w.baseId}
                  onOpen={() => void open(source, base)}
                  dispatch={(action) => dispatch(source, action)}
                />
              ))}
            </ul>
            {!rows.length &&
              (!catalog.data && catalog.pending ? (
                <p role="status">正在读取知识库…</p>
              ) : (
                catalog.data && (
                  <div className="knowledge-no-bases">
                    <BookOpen size={30} />
                    <h3>
                      {filter
                        ? "没有找到匹配的知识库"
                        : selected
                          ? "此来源暂无可用的知识库"
                          : "暂无可用的知识库"}
                    </h3>
                    {(filter || selected) && (
                      <Button
                        variant="ghost"
                        onClick={() => {
                          setFilter("");
                          setScope("");
                        }}
                      >
                        清除筛选
                      </Button>
                    )}
                  </div>
                )
              ))}
          </div>
        </section>
      </KnowledgeDialog>
      {creating && (
        <KnowledgeBaseDialog
          locations={locations}
          defaultLocation={defaultLocation?.id ?? ""}
          pending={pending}
          onSubmit={create}
          onClose={() => setCreating(false)}
        />
      )}
      {settings && (
        <ConnectionList
          connections={c}
          catalog={catalog.data}
          close={() => setSettings(false)}
          edit={edit}
          show={(id) => {
            setFilter("");
            setScope(id);
            setSettings(false);
          }}
        />
      )}
      {target && (
        <Connections
          target={typeof target === "string" ? "new" : target}
          initialError=""
          knowledge={knowledge}
          providers={
            typeof target === "string"
              ? c.providers.filter(
                  (d) => !!directoryKey(d) === (target === "local"),
                )
              : c.providers
          }
          profiles={c.profiles}
          activeId={c.active?.id}
          onClose={() => edit(undefined)}
          onSelect={async (saved) => {
            await c.refreshProfiles();
            borrow(undefined);
            if (saved.id === w.connectionId) w.reloadProfile();
            else refresh();
            if (typeof target === "string") {
              setFilter("");
              setScope("");
            }
            edit(undefined);
            setSettings(false);
          }}
          onRemove={async (id) => {
            await c.remove(id);
            borrow(undefined);
            refresh();
            edit(undefined);
          }}
        />
      )}
    </>
  );
}
