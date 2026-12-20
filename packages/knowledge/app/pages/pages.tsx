import { KnowledgeMenu } from "../components/layers.js";
import { useCallback, useState, type ReactNode } from "react";
import {
  Database,
  FileText,
  MoreVertical,
  Search,
  Upload,
  ExternalLink,
  RefreshCw,
  Trash2,
  Pencil,
  ArrowLeft,
  LoaderCircle,
  ListTodo,
  X,
  Download,
} from "lucide-react";
import { Input } from "design-system/components/ui/input";
import { Button } from "design-system/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuItem,
} from "design-system/components/ui/dropdown-menu";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "design-system/components/ui/tabs";
import type { KnowledgeBase, KnowledgeJob } from "@mewvis/knowledge-sdk";
import type { KnowledgeWorkspace } from "./workspace.js";
import {
  KnowledgeDocumentView,
  KnowledgeSearchPanel,
} from "../components/reader.js";
import {
  activeStates,
  baseLabels,
  formatTime,
  jobLabels,
  kindLabels,
  locationText,
} from "../components/helpers.js";
import { useLoad } from "../components/resources.js";

export function KnowledgeEmpty({
  title,
  children,
  action,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="knowledge-empty">
      <FileText size={32} />
      <h2>{title}</h2>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

function BaseActions({
  workspace: w,
  base,
}: {
  workspace: KnowledgeWorkspace;
  base: KnowledgeBase;
}) {
  const allowed = (method: string) => w.can(method, base);
  if (
    !w.canImport(base) &&
    !["bases.update", "bases.reindex", "bases.delete"].some(allowed)
  )
    return null;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`${base.name}的更多操作`}
        >
          <MoreVertical size={18} />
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
        {w.canImport(base) && (
          <DropdownMenuItem
            onSelect={() => {
              w.selectBase(base.id);
              w.setDialog({ kind: "import" });
            }}
          >
            <Upload />
            导入资料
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

export function KnowledgeManagerPage({
  workspace: w,
}: {
  workspace: KnowledgeWorkspace;
}) {
  const [filter, setFilter] = useState("");
  const bases = w.bases.items.filter((base) =>
    `${base.name} ${base.description ?? ""}`
      .toLowerCase()
      .includes(filter.toLowerCase()),
  );
  return (
    <section className="knowledge-management">
      <div className="knowledge-list-heading">
        <h2>
          全部知识库{" "}
          <span>
            {w.bases.items.length}
            {w.bases.hasMore ? "+" : ""}
          </span>
        </h2>
        <div className="knowledge-filter">
          <Search size={18} />
          <Input
            aria-label="搜索知识库"
            placeholder="搜索知识库"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
          />
        </div>
      </div>
      <div className="knowledge-table-scroll">
        <table className="knowledge-base-table">
          <thead>
            <tr>
              <th>知识库</th>
              <th>文档</th>
              <th>片段</th>
              <th>状态</th>
              <th>最近更新</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {bases.map((base) => (
              <tr key={base.id}>
                <td>
                  <div className="knowledge-base-identity">
                    <span className="knowledge-icon-tile">
                      <Database />
                    </span>
                    <div>
                      <strong>{base.name}</strong>
                      <p>{base.description || "尚未添加描述"}</p>
                    </div>
                  </div>
                </td>
                <td>{base.documentCount ?? "—"}</td>
                <td>{base.chunkCount ?? "—"}</td>
                <td>
                  <span className={`knowledge-state is-${base.state}`}>
                    {baseLabels[base.state]}
                  </span>
                </td>
                <td>{formatTime(base.updatedAt)}</td>
                <td>
                  <div className="knowledge-row-actions">
                    <Button
                      variant={
                        base.state === "empty" && w.canImport(base)
                          ? "ghost"
                          : "outline"
                      }
                      onClick={() => {
                        w.selectBase(base.id);
                        w.setView("workspace");
                        if (base.state === "empty" && w.canImport(base))
                          w.setDialog({ kind: "import" });
                      }}
                    >
                      {base.state === "empty" && w.canImport(base) ? (
                        <>
                          <Upload />
                          导入资料
                        </>
                      ) : (
                        <>
                          <ExternalLink />
                          打开
                        </>
                      )}
                    </Button>
                    <BaseActions workspace={w} base={base} />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!bases.length && (
        <KnowledgeEmpty
          title={
            w.bases.pending
              ? "正在加载知识库…"
              : filter
                ? "没有匹配的知识库"
                : "从一个知识库开始"
          }
        >
          {filter
            ? "试试其他名称。"
            : w.globalCan("bases.create")
              ? "新建知识库，然后导入需要整理和检索的资料。"
              : "请检查当前连接和知识库访问权限。"}
        </KnowledgeEmpty>
      )}
      <div className="knowledge-list-footer">
        <span>已加载 {w.bases.items.length} 个知识库</span>
        {w.bases.items.some(
          (base) =>
            w.can("bases.update", base) ||
            w.can("bases.reindex", base) ||
            w.can("bases.delete", base),
        ) && <span>名称、描述及索引操作可在更多菜单中管理。</span>}
      </div>
      {w.bases.hasMore && (
        <Button
          variant="outline"
          onClick={() => void w.bases.more()}
          disabled={w.bases.pending}
        >
          加载更多知识库
        </Button>
      )}
    </section>
  );
}

export function KnowledgeWorkbench({
  workspace: w,
}: {
  workspace: KnowledgeWorkspace;
}) {
  const [filter, setFilter] = useState("");
  const [tab, setTab] = useState("text");
  const document = w.document;
  const canReplace = document && w.canImport(w.base, document);
  const showReader = w.showReader;
  const canDownload =
    document?.source?.attachmentId &&
    w.can("attachments.get") &&
    w.can("attachments.createDownload");
  const canReparse = document?.canReparse && w.can("documents.reparse");
  const showSearch = w.can("search") && (!showReader || w.view === "search");
  const sidebar = w.sidebar && w.can("documents.list") && showReader;
  const invoke = (action: () => Promise<void>) => {
    void w.run(action).catch(() => {});
  };
  return (
    <div
      className={`knowledge-workbench ${showReader ? "" : "search-only"}`}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          !event.defaultPrevented &&
          w.view !== "workspace"
        )
          w.setView("workspace");
      }}
    >
      {sidebar && (
        <aside className="knowledge-documents" aria-label="文档导航">
          <h2>
            文档 <span>{w.base?.documentCount ?? "—"}</span>
          </h2>
          <div className="knowledge-filter">
            <Search size={16} />
            <Input
              aria-label="搜索已加载文档"
              placeholder="筛选已加载的文档"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
          </div>
          <div className="knowledge-document-list">
            {w.documents.items
              .filter((item) =>
                item.title.toLowerCase().includes(filter.toLowerCase()),
              )
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={item.id === w.documentId ? "is-selected" : ""}
                  onClick={() => {
                    setTab("text");
                    w.locate({
                      id: "selection",
                      knowledgeBaseId: item.knowledgeBaseId,
                      documentId: item.id,
                      title: item.title,
                      text: "",
                    });
                  }}
                >
                  <FileText size={18} />
                  <span title={item.title}>{item.title}</span>
                </button>
              ))}
            {filter &&
              !w.documents.items.some((item) =>
                item.title.toLowerCase().includes(filter.toLowerCase()),
              ) && <p className="knowledge-muted">未找到匹配的文档</p>}
            {w.documents.hasMore && (
              <Button
                variant="ghost"
                disabled={w.documents.pending}
                onClick={() => void w.documents.more()}
              >
                加载更多文档
              </Button>
            )}
          </div>
        </aside>
      )}
      {showReader && (
        <section className="knowledge-reader-pane" aria-label="文档阅读">
          {document && (
            <div className="knowledge-reader-toolbar">
              <FileText size={16} />
              <span title={document.title}>{document.title}</span>
              {canDownload && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    invoke(async () =>
                      w.openAttachment({
                        knowledgeBaseId: document.knowledgeBaseId,
                        attachmentId: document.source!.attachmentId!,
                      }),
                    )
                  }
                >
                  查看原件
                </Button>
              )}
              {(w.can("documents.delete") ||
                w.can("documents.reindex") ||
                canReplace ||
                canDownload ||
                canReparse) && (
                <DropdownMenu modal={false}>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label="文档操作">
                      <MoreVertical />
                    </Button>
                  </DropdownMenuTrigger>
                  <KnowledgeMenu>
                    {canDownload && (
                      <DropdownMenuItem
                        onSelect={() =>
                          invoke(async () =>
                            w.downloadAttachment({
                              knowledgeBaseId: document.knowledgeBaseId,
                              attachmentId: document.source!.attachmentId!,
                            }),
                          )
                        }
                      >
                        <Download />
                        下载原件
                      </DropdownMenuItem>
                    )}
                    {canReparse && (
                      <DropdownMenuItem
                        onSelect={() =>
                          w.setDialog({
                            kind: "confirm",
                            title: "重新解析原件",
                            description: "使用保存的原件重新生成正文与索引。",
                            action: async () =>
                              w.accepted(
                                await w.client.documents.reparse(
                                  {
                                    knowledgeBaseId: document.knowledgeBaseId,
                                    documentId: document.id,
                                  },
                                  w.mutationOptions(),
                                ),
                              ),
                          })
                        }
                      >
                        <RefreshCw />
                        重新解析
                      </DropdownMenuItem>
                    )}
                    {canReplace && (
                      <DropdownMenuItem
                        onSelect={() =>
                          w.setDialog({ kind: "import", replace: document })
                        }
                      >
                        <Upload />
                        替换文档
                      </DropdownMenuItem>
                    )}
                    {w.can("documents.reindex") && (
                      <DropdownMenuItem
                        onSelect={() =>
                          w.setDialog({
                            kind: "confirm",
                            title: "重建文档索引",
                            description: `重新生成「${document.title}」的片段和索引，完成前保留现有内容。`,
                            action: async () =>
                              w.accepted(
                                await w.client.documents.reindex(
                                  {
                                    knowledgeBaseId: document.knowledgeBaseId,
                                    documentIds: [document.id],
                                  },
                                  w.mutationOptions(),
                                ),
                              ),
                          })
                        }
                      >
                        <RefreshCw />
                        重建索引
                      </DropdownMenuItem>
                    )}
                    {w.can("documents.delete") && (
                      <DropdownMenuItem
                        variant="destructive"
                        onSelect={() =>
                          w.setDialog({
                            kind: "confirm",
                            title: "删除文档",
                            description: `将删除「${document.title}」的正文、片段和索引，此操作无法撤销。`,
                            destructive: true,
                            action: async () => {
                              w.accepted(
                                await w.client.documents.delete(
                                  {
                                    knowledgeBaseId: document.knowledgeBaseId,
                                    documentIds: [document.id],
                                  },
                                  w.mutationOptions(),
                                ),
                              );
                              w.setDocumentId("");
                            },
                          })
                        }
                      >
                        <Trash2 />
                        删除文档
                      </DropdownMenuItem>
                    )}
                  </KnowledgeMenu>
                </DropdownMenu>
              )}
            </div>
          )}
          {document ? (
            <div className="knowledge-reader-content">
              <div className="knowledge-document-heading">
                <h1>{document.title.replace(/\.(md|markdown|txt)$/i, "")}</h1>
                <p>
                  {document.state === "ready" ? "已就绪" : "处理中"} ·{" "}
                  {document.chunkCount === undefined
                    ? ""
                    : document.chunkCount + " 个片段 · "}
                  {formatTime(document.updatedAt)} 更新
                </p>
              </div>
              <Tabs
                value={
                  w.evidence?.documentId === document.id &&
                  w.evidence.id !== "selection"
                    ? "text"
                    : tab
                }
                onValueChange={(value) => {
                  setTab(value);
                  if (w.evidence)
                    w.locate({
                      id: "selection",
                      knowledgeBaseId: document.knowledgeBaseId,
                      documentId: document.id,
                      title: document.title,
                      text: "",
                    });
                }}
              >
                {w.can("chunks.list") && (
                  <TabsList variant="line">
                    <TabsTrigger value="text">原文</TabsTrigger>
                    <TabsTrigger value="chunks">片段</TabsTrigger>
                  </TabsList>
                )}
                <TabsContent value="text">
                  <KnowledgeDocumentView
                    document={document}
                    {...(w.evidence ? { evidence: w.evidence } : {})}
                  />
                </TabsContent>
                <TabsContent value="chunks">
                  <div className="knowledge-chunks">
                    {w.chunks.items.map((chunk) => (
                      <article key={chunk.id}>
                        <div>
                          <strong>片段 {chunk.ordinal + 1}</strong>
                          <span>{locationText(chunk)}</span>
                        </div>
                        <p>{chunk.text}</p>
                        <Button
                          variant="link"
                          onClick={() => {
                            setTab("text");
                            w.locate({ ...chunk, chunkId: chunk.id });
                          }}
                        >
                          定位到原文 <ArrowLeft size={14} />
                        </Button>
                      </article>
                    ))}
                    {w.chunks.hasMore && (
                      <Button
                        variant="outline"
                        disabled={w.chunks.pending}
                        onClick={() => void w.chunks.more()}
                      >
                        加载更多片段
                      </Button>
                    )}
                  </div>
                </TabsContent>
              </Tabs>
            </div>
          ) : (
            <KnowledgeEmpty
              title={
                w.documentPending || w.documents.pending
                  ? "正在加载资料…"
                  : w.documents.items.length
                    ? "请选择一份文档"
                    : w.canImport()
                      ? "导入第一份文档"
                      : "当前知识库还没有资料"
              }
            >
              {!w.documentPending &&
                !w.documents.pending &&
                !w.documents.items.length &&
                (w.canImport()
                  ? "点击工具栏的「导入文档」添加资料。"
                  : "可以切换其他知识库，或联系资料管理员。")}
            </KnowledgeEmpty>
          )}
        </section>
      )}
      {!showReader && !w.can("search") && w.view !== "tasks" && (
        <KnowledgeEmpty
          title={w.canImport() ? "可提交资料" : "当前没有阅读或检索权限"}
        >
          此服务不提供文档列表。
        </KnowledgeEmpty>
      )}
      {w.view === "tasks" && w.can("jobs.list") ? (
        <KnowledgeTasksPage workspace={w} />
      ) : (
        w.base &&
        showSearch && (
          <KnowledgeSearchPanel
            {...(showReader ? { onClose: () => w.setView("workspace") } : {})}
            {...(!showReader && w.base.description
              ? { description: w.base.description }
              : {})}
            knowledgeBaseName={w.base.name}
            capabilities={w.base.capabilities}
            query={w.query}
            onQueryChange={w.setQuery}
            mode={w.mode}
            onModeChange={w.setMode}
            onSearch={() => void w.search()}
            onLocate={(hit) => {
              setTab("text");
              w.locate(hit);
              if (!showReader) w.setView("workspace");
            }}
            pending={w.searching}
            {...(w.result ? { result: w.result } : {})}
            {...(w.evidence ? { selectedHitId: w.evidence.id } : {})}
          />
        )
      )}
    </div>
  );
}

function JobDetails({
  workspace: w,
  job,
}: {
  workspace: KnowledgeWorkspace;
  job: KnowledgeJob;
}) {
  const loaded = useLoad(
    useCallback(
      (signal: AbortSignal) =>
        w.client.jobs.get(
          { knowledgeBaseId: job.knowledgeBaseId, jobId: job.id },
          { signal },
        ),
      [w.client, job.id, job.updatedAt],
    ),
  );
  const data = loaded.data ?? job;
  return (
    <div className="knowledge-job-detail">
      <p>任务 ID：{job.id}</p>
      {data.error && <p className="knowledge-error">{data.error.message}</p>}
      {data.result?.documents.map((item, index) => (
        <div key={index}>
          <span>
            {w.documents.items.find(
              (document) => document.id === item.documentId,
            )?.title ?? `资料 ${index + 1}`}
          </span>
          <strong
            className={
              item.status === "failed" ? "knowledge-error" : "knowledge-success"
            }
          >
            {
              { succeeded: "成功", skipped: "已跳过", failed: "失败" }[
                item.status
              ]
            }
          </strong>
          {item.error && (
            <p className="knowledge-error">{item.error.message}</p>
          )}
        </div>
      ))}
      {loaded.pending && <p>正在读取详情…</p>}
    </div>
  );
}

export function KnowledgeTasksPage({
  workspace: w,
}: {
  workspace: KnowledgeWorkspace;
}) {
  const [expanded, setExpanded] = useState("");
  const jobs = w.jobs.items;
  return (
    <aside className="knowledge-tasks" aria-label="任务">
      <div className="knowledge-list-heading">
        <h2>最近任务</h2>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="刷新任务"
          onClick={w.refreshJobs}
          disabled={w.jobs.pending}
        >
          <RefreshCw />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="关闭任务"
          onClick={() => w.setView("workspace")}
        >
          <X />
        </Button>
      </div>
      {!jobs.length && (
        <KnowledgeEmpty title={w.jobs.pending ? "正在读取任务…" : "还没有任务"}>
          导入、删除和索引维护的处理进度会显示在这里。
        </KnowledgeEmpty>
      )}
      {jobs.map((job) => (
        <article className="knowledge-job" key={job.id}>
          <div className="knowledge-job-heading">
            <ListTodo size={22} />
            <div>
              <h3>{kindLabels[job.kind]}</h3>
              <p>
                {formatTime(job.createdAt)} · 已处理 {job.progress.processed} /{" "}
                {job.progress.total ?? "—"} · 失败 {job.progress.failed} · 跳过{" "}
                {job.progress.skipped}
              </p>
            </div>
            <span
              className={
                job.state === "failed" ? "knowledge-error" : "knowledge-muted"
              }
            >
              {activeStates.has(job.state) && (
                <LoaderCircle size={14} className="knowledge-spin" />
              )}
              {jobLabels[job.state]}
            </span>
            {w.can("jobs.get") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setExpanded(expanded === job.id ? "" : job.id)}
              >
                {expanded === job.id ? "收起" : "详情"}
              </Button>
            )}
            {activeStates.has(job.state) &&
              job.state !== "cancelling" &&
              w.can("jobs.cancel") && (
                <Button
                  variant="outline"
                  disabled={w.busy}
                  onClick={() => {
                    void w
                      .run(async () =>
                        w.accepted(
                          await w.client.jobs.cancel(
                            {
                              knowledgeBaseId: job.knowledgeBaseId,
                              jobId: job.id,
                            },
                            w.mutationOptions(),
                          ),
                        ),
                      )
                      .catch(() => {});
                  }}
                >
                  取消任务
                </Button>
              )}
          </div>
          {expanded === job.id && <JobDetails workspace={w} job={job} />}
        </article>
      ))}
      {w.jobs.hasMore && (
        <Button
          variant="outline"
          onClick={() => void w.jobs.more()}
          disabled={w.jobs.pending}
        >
          加载更多任务
        </Button>
      )}
    </aside>
  );
}
