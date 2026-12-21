import { KnowledgeMenu } from "../components/layers.js";
import {
  useCallback,
  useState,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import {
  FileText,
  CircleCheck,
  Search,
  FileType,
  File,
  MoreHorizontal,
  PanelLeft,
  Settings2,
  Clipboard,
  FilePlus2,
  ScanLine,
  Upload,
  RefreshCw,
  Trash2,
  ArrowLeft,
  LoaderCircle,
  ListTodo,
  X,
  Download,
} from "lucide-react";
import { BasePicker, WorkspaceActions } from "../components/toolbar.js";
import { Input } from "design-system/components/ui/input";
import { ReaderSearch, SearchPage } from "../components/search.js";
import { importModes } from "../components/capabilities.js";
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
import type { KnowledgeJob } from "@mewvis/knowledge-sdk";
import type { KnowledgeWorkspace } from "./workspace.js";
import { KnowledgeDocumentView } from "../components/reader.js";
import {
  activeStates,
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

function FirstImport({ workspace: w }: { workspace: KnowledgeWorkspace }) {
  const base = w.base!;
  const { allowFiles, allowText } = importModes(base.capabilities);
  const [dragging, setDragging] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  function add(files: readonly File[]) {
    if (files.length && allowFiles)
      w.setDialog({ kind: "import", base, files });
  }
  return (
    <div className="knowledge-first-import">
      <FilePlus2 size={40} />
      <h2>导入第一份文档</h2>
      <p>
        将资料添加到「{base.name}」
        {w.can("search") ? "，完成后即可检索正文。" : "。"}
      </p>
      {allowFiles && (
        <>
          <input
            ref={picker}
            hidden
            type="file"
            multiple
            onChange={(event) => {
              add(Array.from(event.target.files ?? []));
              event.target.value = "";
            }}
          />
          <button
            className={
              "knowledge-first-drop" + (dragging ? " is-dragging" : "")
            }
            onClick={() => picker.current?.click()}
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              add(Array.from(event.dataTransfer.files));
            }}
          >
            <Upload size={23} />
            <strong>拖放文件到这里，或选择文件</strong>
            <small>
              {base.capabilities.fileExtensions?.join(" · ") ??
                "可一次选择多份文档"}
            </small>
          </button>
        </>
      )}
      <div className="knowledge-dialog-actions">
        <Button onClick={() => w.setDialog({ kind: "import", base })}>
          <Upload />
          导入文档
        </Button>
        {allowText && (
          <>
            {allowFiles && (
              <Button
                variant="outline"
                onClick={() => w.setDialog({ kind: "import", base, text: "" })}
              >
                <Clipboard />
                粘贴文本
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() =>
                w.setDialog({
                  kind: "import",
                  base,
                  text: "## 如何检索资料\n输入关键词并按回车，查找文档中的相关片段。选择片段即可定位到原文。\n\n## 如何更新资料\n在文档右上角的操作菜单里选择替换文档，确认内容后提交。",
                })
              }
            >
              使用示例文档
            </Button>
          </>
        )}
      </div>
    </div>
  );
}

function fileType(title: string) {
  return title
    .match(/\.(md|markdown|txt|pdf|docx?|html?|csv)$/i)?.[1]
    ?.toUpperCase();
}
function DocumentLabel({ title }: { title: string }) {
  const type = fileType(title);
  const Icon = type === "PDF" ? FileType : type === "TXT" ? File : FileText;
  return (
    <>
      <Icon size={17} data-format={type} />
      <span title={title}>
        {type ? title.slice(0, -type.length - 1) : title}
      </span>
      {type && <small>{type === "MARKDOWN" ? "MD" : type}</small>}
    </>
  );
}

export function KnowledgeWorkbench({
  workspace: w,
  subtitle,
}: {
  workspace: KnowledgeWorkspace;
  subtitle: string;
}) {
  const [filter, setFilter] = useState("");
  const filterInput = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState("text");
  const document = w.document;
  const documentStates = {
    ready: w.can("search") ? "可检索" : "已就绪",
    pending: "等待处理",
    indexing: "正在索引",
    failed: "处理失败",
  };
  const format = document && fileType(document.title);
  const canReplace = document && w.canImport(w.base, document);
  const showReader = w.showReader;
  const canDownload =
    document?.source?.attachmentId &&
    w.can("attachments.get") &&
    w.can("attachments.createDownload");
  const canReparse = document?.canReparse && w.can("documents.reparse");
  const frame = useRef<HTMLDivElement>(null);
  const [narrow, setNarrow] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const empty =
    w.can("documents.list") &&
    !w.documents.pending &&
    !w.documents.error &&
    !w.documents.items.length &&
    !w.documents.hasMore &&
    !document &&
    w.canImport();
  const browsing = showReader && w.can("documents.list") && !empty;
  const sidebar = browsing && (narrow ? drawer : w.sidebar);
  const toggle = narrow ? () => setDrawer(!drawer) : w.toggleSidebar;
  const picker = <BasePicker workspace={w} subtitle={subtitle} />;
  const actions = (
    <WorkspaceActions workspace={w} manage={false} upload={!empty} />
  );
  const needle = filter.trim().toLowerCase();
  const items = needle
    ? w.documents.items.filter((item) =>
        item.title.toLowerCase().includes(needle),
      )
    : w.documents.items;
  const locate: KnowledgeWorkspace["locate"] = (target) => {
    setTab("text");
    w.locate(target);
    setDrawer(false);
  };
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setNarrow(entry.contentRect.width <= 700);
    });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const root = frame.current;
    if (!root) return;
    const shortcut = (event: KeyboardEvent) => {
      if (
        !(event.metaKey || event.ctrlKey) ||
        event.key.toLowerCase() !== "k" ||
        event.defaultPrevented ||
        w.managing ||
        w.dialog ||
        w.original ||
        !root.offsetWidth ||
        root.closest('[inert], [aria-hidden="true"]') ||
        !w.can("search") ||
        empty
      )
        return;
      event.preventDefault();
      if (w.view === "tasks") w.setView("workspace");
      if (browsing) {
        setDrawer(false);
        w.setDialog({ kind: "search" });
        return;
      }
      if (w.documentId) w.setDocumentId("");
      requestAnimationFrame(() =>
        root.querySelector<HTMLInputElement>("[data-knowledge-query]")?.focus(),
      );
    };
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [w, browsing, empty]);
  const invoke = (action: () => Promise<void>) => {
    void w.run(action).catch(() => {});
  };
  return (
    <div
      ref={frame}
      className="knowledge-workbench"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return;
        if (w.view === "tasks") w.setView("workspace");
        else if (drawer) setDrawer(false);
      }}
    >
      {sidebar && (
        <>
          {narrow && (
            <button
              aria-label="收起导航"
              className="knowledge-drawer-backdrop"
              onClick={() => setDrawer(false)}
            />
          )}
          <aside className="knowledge-documents" aria-label="文档导航">
            {picker}
            <div className="knowledge-filter">
              <Search size={16} />
              <Input
                ref={filterInput}
                aria-label="筛选文档名"
                placeholder="筛选文档名"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Escape" &&
                    filter &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.stopPropagation();
                    setFilter("");
                  }
                }}
              />
              {filter && (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="清空文档筛选"
                  onClick={() => {
                    filterInput.current?.focus();
                    setFilter("");
                  }}
                >
                  <X />
                </Button>
              )}
            </div>
            <div className="knowledge-document-actions">
              <h2>
                文档{" "}
                <span>{w.base?.documentCount ?? w.documents.items.length}</span>
              </h2>
              {w.canImport() && (
                <Button
                  size="sm"
                  onClick={() => w.setDialog({ kind: "import", base: w.base! })}
                >
                  <Upload />
                  导入文档
                </Button>
              )}
            </div>
            <div className="knowledge-document-scroll">
              <div className="knowledge-document-list">
                {items.map((item) => (
                  <button
                    key={item.id}
                    aria-label={item.title}
                    type="button"
                    className={item.id === w.documentId ? "is-selected" : ""}
                    onClick={() => locate(item.id)}
                  >
                    <DocumentLabel title={item.title} />
                  </button>
                ))}
                {filter && !items.length && (
                  <p className="knowledge-muted">未找到匹配的文档名</p>
                )}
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
            </div>
            <footer>
              <WorkspaceActions workspace={w} />
            </footer>
          </aside>
        </>
      )}
      {empty || (!showReader && !w.can("search")) ? (
        <div className="knowledge-blank">
          <div className="knowledge-topline">
            {picker}
            <Button size="sm" variant="ghost" onClick={w.manageBases}>
              <Settings2 />
              管理知识库
            </Button>
            {actions}
          </div>
          {w.canImport() ? (
            <FirstImport workspace={w} />
          ) : (
            <KnowledgeEmpty title="当前没有阅读或检索权限">
              请联系管理员或切换其他知识库。
            </KnowledgeEmpty>
          )}
        </div>
      ) : !showReader ? (
        <SearchPage
          workspace={w}
          picker={picker}
          actions={actions}
          locate={locate}
        />
      ) : (
        <section className="knowledge-reader-pane" aria-label="文档阅读">
          <Tabs value={tab} onValueChange={setTab}>
            <div className="knowledge-reader-toolbar">
              {browsing ? (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={sidebar ? "收起文档列表" : "展开文档列表"}
                  onClick={toggle}
                >
                  <PanelLeft />
                </Button>
              ) : (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => w.setDocumentId("")}
                >
                  <ArrowLeft />
                  返回检索
                </Button>
              )}
              {!sidebar && !narrow && picker}
              {document && w.can("chunks.list") && (
                <TabsList variant="line">
                  <TabsTrigger value="text">正文</TabsTrigger>
                  <TabsTrigger value="chunks">片段</TabsTrigger>
                </TabsList>
              )}
              <div className="knowledge-toolbar-center">
                {browsing && w.can("search") && (
                  <ReaderSearch workspace={w} locate={locate} />
                )}
              </div>
              {document && (
                <>
                  {canDownload && (
                    <Button
                      className="knowledge-open-original"
                      aria-label="查看原件"
                      title="查看原件"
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
                      <ScanLine />
                      <span>查看原件</span>
                    </Button>
                  )}
                  {(w.can("documents.delete") ||
                    w.can("documents.reindex") ||
                    canReplace ||
                    canDownload ||
                    canReparse) && (
                    <DropdownMenu modal={false}>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label="文档操作"
                        >
                          <MoreHorizontal />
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
                                description:
                                  "使用保存的原件重新生成正文与索引。",
                                action: async () =>
                                  w.accepted(
                                    await w.client.documents.reparse(
                                      {
                                        knowledgeBaseId:
                                          document.knowledgeBaseId,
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
                              w.setDialog({
                                kind: "import",
                                base: w.base!,
                                replace: document,
                              })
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
                                        knowledgeBaseId:
                                          document.knowledgeBaseId,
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
                                        knowledgeBaseId:
                                          document.knowledgeBaseId,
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
                </>
              )}
            </div>
            {document ? (
              <div className="knowledge-reader-scroll" key={document.id}>
                <div className="knowledge-reader-content">
                  <div className="knowledge-document-heading">
                    <h1>
                      {document.title.replace(/\.(md|markdown|txt)$/i, "")}
                    </h1>
                    <p>
                      <span
                        className={
                          document.state === "ready" ? "knowledge-success" : ""
                        }
                      >
                        {document.state === "ready" && (
                          <CircleCheck size={14} />
                        )}
                        {documentStates[document.state]}
                      </span>
                      {format && (
                        <span>
                          {format === "MD" || format === "MARKDOWN"
                            ? "Markdown"
                            : format}
                        </span>
                      )}
                      {document.chunkCount !== undefined && (
                        <span>{document.chunkCount} 个片段</span>
                      )}
                      {document.updatedAt && (
                        <span>{formatTime(document.updatedAt)} 更新</span>
                      )}
                    </p>
                  </div>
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
                </div>
              </div>
            ) : (
              <KnowledgeEmpty
                title={
                  w.documentPending || w.documents.pending
                    ? "正在加载资料…"
                    : w.documents.items.length
                      ? "请选择一份文档"
                      : "当前知识库还没有资料"
                }
              />
            )}
          </Tabs>
        </section>
      )}
      {w.view === "tasks" && w.can("jobs.list") && (
        <KnowledgeTasksPage workspace={w} />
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
