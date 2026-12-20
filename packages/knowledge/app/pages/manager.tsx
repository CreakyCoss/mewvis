import {
  BookOpen,
  BookOpenText,
  Plus,
  Search,
  Settings2,
  X,
  CircleCheck,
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
import type { KnowledgeBase, ConnectionProfile } from "@mewvis/knowledge-sdk";
import { MiniBook } from "../components/welcome.js";
import {
  baseLabels,
  directoryKey,
  profileDirectory,
} from "../components/helpers.js";
import { useState, useCallback, useEffect } from "react";
import { Input } from "design-system/components/ui/input";
import {
  KnowledgeDialog,
  KnowledgeSelect,
  KnowledgeMenu,
} from "../components/layers.js";
import { useLoad } from "../components/resources.js";
import { Connections } from "../components/connections.js";
import { Notice, WorkspaceDialogs } from "../components/actions.js";
import { useKnowledgeWorkspace, type KnowledgeWorkspace } from "./workspace.js";
import {
  connectionError,
  type ProviderConnections,
} from "../hooks/use-provider-connections.js";

function BaseActions({
  workspace: w,
  base,
}: {
  workspace: KnowledgeWorkspace;
  base: KnowledgeBase;
}) {
  const allowed = (method: string) => w.can(method, base);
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
            onSelect={() => w.setDialog({ kind: "edit-base", base })}
          >
            <Pencil />
            编辑信息
          </DropdownMenuItem>
        )}
        {allowed("bases.reindex") && (
          <DropdownMenuItem
            onSelect={() =>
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
              })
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
              })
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

type CatalogProps = {
  profile: ConnectionProfile;
  directory: string | undefined;
  onOpen: (baseId: string) => void;
  onEdit: (() => void) | undefined;
};

function matches(base: KnowledgeBase, filter: string) {
  return [base.name, base.description].some((value) =>
    value?.toLowerCase().includes(filter.trim().toLowerCase()),
  );
}

function Filter({
  value,
  change,
  all = false,
}: {
  value: string;
  change: (v: string) => void;
  all?: boolean;
}) {
  return (
    <div className="knowledge-filter">
      <Search size={16} />
      <Input
        aria-label="搜索知识库"
        placeholder={all ? "搜索所有连接中的知识库" : "搜索此连接下的知识库"}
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
  current,
  onOpen,
  workspace: w,
}: {
  base: KnowledgeBase;
  current: boolean;
  onOpen: () => void;
  workspace?: KnowledgeWorkspace;
}) {
  const methods = base.capabilities.methods;
  const limited =
    methods.includes("search") &&
    !methods.includes("documents.list") &&
    !methods.includes("documents.get");
  const details = [
    limited ? "仅检索" : undefined,
    base.documentCount != null ? base.documentCount + " 份文档" : undefined,
    base.state !== "ready" ? baseLabels[base.state] : undefined,
    base.description,
  ]
    .filter(Boolean)
    .join(" · ");
  const Icon = current ? BookOpenText : BookOpen;
  return (
    <li className={"knowledge-base-row" + (current ? " is-current" : "")}>
      <button
        type="button"
        className="knowledge-open-base"
        aria-label={`打开${base.name}`}
        onClick={onOpen}
      >
        <span className="knowledge-icon-tile">
          <Icon size={18} />
        </span>
        <span>
          <strong title={base.name}>{base.name}</strong>
          {current && <span className="knowledge-badge">当前</span>}
          {details && <small title={details}>{details}</small>}
        </span>
      </button>
      {w?.canImport(base) && (
        <Button
          variant="ghost"
          size="sm"
          aria-label={`导入到${base.name}`}
          onClick={() => w.setDialog({ kind: "import", base })}
        >
          <Upload />
          <span>导入</span>
        </Button>
      )}
      {w && <BaseActions workspace={w} base={base} />}
    </li>
  );
}

function Catalog({
  workspace: w,
  profile,
  directory,
  onOpen,
  onEdit,
}: CatalogProps & { workspace: KnowledgeWorkspace }) {
  const [filter, setFilter] = useState("");
  const rows = w.bases.items.filter((b) => matches(b, filter));
  const loading = w.connection.pending || w.bases.pending;
  const unavailable = !!(w.connection.error || w.bases.error);
  const create = w.globalCan("bases.create") && (
    <Button onClick={() => w.setDialog({ kind: "create-base" })}>
      <Plus />
      新建知识库
    </Button>
  );
  return (
    <>
      <div className="knowledge-catalog-header">
        <h3 title={profile.name}>{profile.name}</h3>
        {!loading && !unavailable && (
          <small>
            {w.bases.items.length}
            {w.bases.hasMore ? "+" : ""} 个知识库
          </small>
        )}
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label="连接状态"
          title="连接状态"
          onClick={() => w.setDialog({ kind: "status" })}
        >
          {w.connection.data?.probe.status === "ready" ? (
            <CircleCheck className="knowledge-success" />
          ) : (
            <CircleAlert className="knowledge-warning" />
          )}
        </Button>
        {onEdit && (
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Settings2 />
            连接设置
          </Button>
        )}
      </div>
      <Notice workspace={w} />
      {!!w.bases.items.length && (
        <div className="knowledge-catalog-tools">
          <Filter value={filter} change={setFilter} />
          {create}
        </div>
      )}
      <div className="knowledge-catalog-scroll">
        <ul aria-label="知识库列表">
          {rows.map((base) => (
            <BaseRow
              key={base.id}
              base={base}
              current={base.id === w.baseId}
              onOpen={() => onOpen(base.id)}
              workspace={w}
            />
          ))}
        </ul>
        {unavailable ? (
          <Button
            variant="outline"
            onClick={() => {
              w.setNotice(undefined);
              w.recheck();
              w.refreshBases();
            }}
          >
            重试
          </Button>
        ) : loading ? (
          <p role="status">正在读取知识库…</p>
        ) : (
          !rows.length &&
          (filter ? (
            <p>没有找到匹配的知识库</p>
          ) : (
            <div className="knowledge-no-bases">
              <MiniBook />
              <h3>此连接下还没有知识库</h3>
              {directory && <small title={directory}>{directory}</small>}
              {create}
            </div>
          ))
        )}
        {w.bases.hasMore && (
          <Button
            variant="ghost"
            disabled={loading}
            onClick={() => void w.bases.more()}
          >
            加载更多知识库
          </Button>
        )}
      </div>
    </>
  );
}

// A borrowed connection is scoped to this catalog. It never selects a document,
// changes reader preferences or replaces the active connection.
function OtherCatalog(
  props: CatalogProps & { connections: ProviderConnections },
) {
  const { knowledge } = props.connections;
  const id = props.profile.id;
  const state = useLoad(
    useCallback(
      async (signal: AbortSignal) => {
        const client = await knowledge.open(id);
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
      <div role="alert">
        {connectionError(state.error)}
        {props.onEdit && <Button onClick={props.onEdit}>连接设置</Button>}
      </div>
    );
  if (!state.data) return <p role="status">正在连接…</p>;
  return <BorrowedCatalog {...props} client={state.data} />;
}
function BorrowedCatalog(
  props: CatalogProps & { client: KnowledgeWorkspace["client"] },
) {
  const w = useKnowledgeWorkspace({
    client: props.client,
    serviceLabel: props.profile.name,
    connectionId: props.profile.id,
    catalogOnly: true,
  });
  return (
    <>
      <Catalog {...props} workspace={w} />
      <WorkspaceDialogs workspace={w} />
    </>
  );
}

function AcrossConnections({
  connections,
  workspace,
  open,
  choose,
}: {
  connections: ProviderConnections;
  workspace: KnowledgeWorkspace;
  open: (profile: ConnectionProfile, id: string) => void;
  choose: (id: string) => void;
}) {
  const { knowledge, profiles } = connections;
  const [filter, setFilter] = useState("");
  const state = useLoad(useCallback(() => knowledge.bases.list(), [knowledge]));
  const items = state.data?.items.filter((b) => matches(b, filter)) ?? [];
  return (
    <>
      <div className="knowledge-catalog-header">
        <h3>跨连接查找</h3>
        <small>{profiles.length} 个连接</small>
      </div>
      <div className="knowledge-catalog-tools">
        <Filter value={filter} change={setFilter} all />
      </div>
      <div className="knowledge-catalog-scroll">
        {state.pending ? (
          <p role="status">正在查找知识库…</p>
        ) : state.error ? (
          <p role="alert">{connectionError(state.error)}</p>
        ) : (
          <>
            {!items.length && <p>没有找到匹配的知识库</p>}
            {profiles.map((profile) => {
              const bases = items.filter((b) => b.connectionId === profile.id);
              const failed = state.data?.unavailable.some(
                (entry) => entry.connectionId === profile.id,
              );
              if (!bases.length && !failed) return null;
              return (
                <section key={profile.id}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => choose(profile.id)}
                  >
                    {profile.name} ·{" "}
                    {failed ? "暂不可用" : bases.length + " 个知识库"}
                    <Settings2 />
                  </Button>
                  <ul>
                    {bases.map((base) => (
                      <BaseRow
                        key={base.id}
                        base={base}
                        current={
                          profile.id === connections.active?.id &&
                          base.id === workspace.baseId
                        }
                        onOpen={() => open(profile, base.id)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })}
          </>
        )}
      </div>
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
  const [scope, setScope] = useState(c.active!.id);
  function choose(id: string) {
    setError("");
    setScope(id);
  }
  const [target, edit] = useState<ConnectionProfile | "new">();
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState("");
  const [version, refresh] = useState(0);
  useEffect(() => {
    void c
      .refreshProfiles()
      .catch((reason) => setError(connectionError(reason)));
  }, [c.refreshProfiles]);
  const profile = c.profiles.find((item) => item.id === scope);
  const add = c.manageConnections && !!c.providers.length;
  const across = c.profiles.length > 1;
  function open(p: ConnectionProfile, id: string) {
    if (p.id === c.active?.id) {
      w.selectBase(id);
      return;
    }
    setOpening(true);
    setError("");
    void c
      .select(p, false, id)
      .catch((reason) => setError(connectionError(reason)))
      .finally(() => setOpening(false));
  }
  const props = profile && {
    profile,
    directory: profileDirectory(
      profile,
      c.providers.find((d) => d.id === profile.provider),
    ),
    onOpen: (id: string) => open(profile, id),
    onEdit:
      c.manageConnections && !profile.readOnly
        ? () => edit(profile)
        : undefined,
  };
  return (
    <>
      <KnowledgeDialog
        title="知识库管理"
        busy={opening}
        className="knowledge-manager"
        onClose={w.closeManager}
      >
        <section className="knowledge-management" aria-label="管理知识库">
          <aside aria-label="供应商连接" inert={opening}>
            <h3>供应商连接</h3>
            <div className="knowledge-scope-list">
              {c.profiles.map((p) => {
                const provider = c.providers.find((d) => d.id === p.provider);
                const Icon = directoryKey(provider) ? HardDrive : Cloud;
                return (
                  <button
                    key={p.id}
                    type="button"
                    aria-pressed={p.id === scope}
                    onClick={() => choose(p.id)}
                  >
                    <Icon size={17} />
                    <span>
                      <strong>{p.name}</strong>
                      <small>{provider?.name ?? p.provider}</small>
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="knowledge-scope-select">
              <KnowledgeSelect
                label="供应商连接"
                value={scope || "*"}
                onChange={(value) => choose(value === "*" ? "" : value)}
                options={[
                  ...c.profiles.map((p) => ({ value: p.id, label: p.name })),
                  ...(across ? [{ value: "*", label: "跨连接查找" }] : []),
                ]}
              />
            </div>
            {add && (
              <Button variant="ghost" onClick={() => edit("new")}>
                <Plus />
                添加连接
              </Button>
            )}
            {across && (
              <Button
                variant="ghost"
                className="knowledge-across"
                onClick={() => choose("")}
              >
                <Search />
                跨连接查找
              </Button>
            )}
          </aside>
          <div className="knowledge-catalog" inert={opening}>
            {error && (
              <p className="knowledge-error" role="alert">
                {error}
              </p>
            )}
            {!props ? (
              <AcrossConnections
                connections={c}
                workspace={w}
                open={open}
                choose={choose}
              />
            ) : scope === c.active?.id ? (
              <Catalog {...props} workspace={w} />
            ) : (
              <OtherCatalog
                key={scope + ":" + version}
                {...props}
                connections={c}
              />
            )}
          </div>
        </section>
      </KnowledgeDialog>
      {target && (
        <Connections
          target={target}
          initialError=""
          knowledge={c.knowledge}
          providers={c.providers}
          profiles={c.profiles}
          activeId={c.active?.id}
          onClose={() => edit(undefined)}
          onSelect={async (saved) => {
            await c.refreshProfiles();
            if (saved.id === c.active?.id) {
              w.reloadProfile();
            } else refresh((n) => n + 1);
            choose(saved.id);
            edit(undefined);
          }}
          onRemove={async (id) => {
            await c.remove(id);
            choose(c.active!.id);
            edit(undefined);
          }}
        />
      )}
    </>
  );
}
