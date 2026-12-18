import { useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  CheckCircle2,
  FileText,
  Upload,
  X,
  LoaderCircle,
  AlertCircle,
  Database,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "design-system/components/ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "design-system/components/ui/sheet";
import {
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
} from "design-system/components/ui/tabs";
import type {
  KnowledgeBase,
  KnowledgeConnection,
  KnowledgeAttachment,
  KnowledgeFilePreview,
  KnowledgeFileImportInput,
  KnowledgeBaseCreateInput,
  KnowledgeDocument,
  KnowledgeImportInput,
  KnowledgeMutationOptions,
} from "@mewvis/knowledge-sdk";
import { KnowledgeDocumentView } from "./reader.js";
import { importModes } from "./capabilities.js";
import { digestText, errorText } from "./helpers.js";

export interface KnowledgeBaseDialogProps {
  readonly base?: KnowledgeBase;
  readonly pending?: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (input: KnowledgeBaseCreateInput) => Promise<void>;
}
export function KnowledgeBaseDialog(props: KnowledgeBaseDialogProps) {
  const [name, setName] = useState(props.base?.name ?? "");
  const [description, setDescription] = useState(props.base?.description ?? "");
  const [error, setError] = useState("");
  const Surface = props.base ? Sheet : Dialog;
  const Content = props.base ? SheetContent : DialogContent;
  const Title = props.base ? SheetTitle : DialogTitle;
  const Description = props.base ? SheetDescription : DialogDescription;
  return (
    <Surface
      open
      onOpenChange={(open) => {
        if (!open && !props.pending) props.onClose();
      }}
    >
      <Content
        className={`knowledge-ui knowledge-base-dialog ${props.base ? "knowledge-edit-drawer" : ""}`}
        showCloseButton={!props.pending}
        onEscapeKeyDown={(event) => {
          if (props.pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (props.pending) event.preventDefault();
        }}
      >
        <div className="knowledge-dialog-heading">
          <span className="knowledge-icon-tile">
            <Database />
          </span>
          <div>
            <Title>{props.base ? "编辑知识库" : "新建知识库"}</Title>
            <Description>为资料起一个容易识别的名称。</Description>
          </div>
        </div>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setError("");
            void props
              .onSubmit({ name: name.trim(), description: description.trim() })
              .catch((reason) => setError(errorText(reason)));
          }}
        >
          <label htmlFor="knowledge-base-name">知识库名称</label>
          <input
            id="knowledge-base-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={200}
            autoFocus
            required
            disabled={props.pending}
          />
          <label htmlFor="knowledge-base-description">
            描述 <span className="knowledge-muted">（选填）</span>
          </label>
          <textarea
            id="knowledge-base-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            rows={3}
            maxLength={2000}
            disabled={props.pending}
            placeholder="这里保存哪些资料？"
          />
          {error && (
            <p role="alert" className="knowledge-error">
              {error}
            </p>
          )}
          <div className="knowledge-dialog-actions">
            <Button
              type="button"
              variant="outline"
              onClick={props.onClose}
              disabled={props.pending}
            >
              取消
            </Button>
            <Button type="submit" disabled={!name.trim() || props.pending}>
              {props.pending && <LoaderCircle className="knowledge-spin" />}
              {props.base ? "保存修改" : "创建知识库"}
            </Button>
          </div>
        </form>
      </Content>
    </Surface>
  );
}

export interface KnowledgeImportDialogProps {
  readonly bases: readonly KnowledgeBase[];
  readonly knowledgeBaseId: string;
  readonly replacement?: KnowledgeDocument;
  readonly pending?: boolean;
  readonly idempotency?: boolean;
  readonly client: KnowledgeConnection;
  readonly onSubmitFiles: (
    input: KnowledgeFileImportInput,
    options?: KnowledgeMutationOptions,
  ) => Promise<void>;
  readonly onClose: () => void;
  readonly onSubmit: (
    input: KnowledgeImportInput,
    options?: KnowledgeMutationOptions,
  ) => Promise<void>;
}
interface Entry {
  id: string;
  name: string;
  bytes: number;
  attachment?: KnowledgeAttachment;
  preview?: KnowledgeFilePreview;
  error?: string;
}
export function KnowledgeImportDialog(props: KnowledgeImportDialogProps) {
  const [target, setTarget] = useState(props.knowledgeBaseId);
  const [preferredTab, setTab] = useState("files");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState("");
  const [title, setTitle] = useState(props.replacement?.title ?? "未命名文本");
  const [text, setText] = useState("");
  const [policy, setPolicy] = useState<"skip" | "reject" | "replace">("skip");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const controller = useRef(new AbortController());
  const receipt = useRef<{ fingerprint: string; key: string } | undefined>(
    undefined,
  );
  const prepared = useRef(new Map<string, () => Promise<void>>());
  const removed = useRef(new Set<string>());
  const submitted = useRef(new Set<string>());
  useEffect(() => {
    const operation = new AbortController();
    controller.current = operation;
    return () => {
      operation.abort();
      for (const [id, discard] of prepared.current)
        if (!submitted.current.has(id)) void discard().catch(() => {});
      prepared.current.clear();
    };
  }, []);
  const chosenBase = props.bases.find((base) => base.id === target);
  const caps = chosenBase?.capabilities;
  const { allowFiles, allowText } = importModes(
    caps,

    props.replacement,
  );
  const tab =
    allowFiles && (preferredTab === "files" || !allowText) ? "files" : "text";
  const maximum = caps?.limits?.maxImportDocuments;
  const extensions = allowFiles ? caps?.fileExtensions : undefined;
  const limitBytes = caps?.limits?.maxAttachmentBytes;
  const batchBytes = caps?.limits?.maxBatchBytes;
  const describeBytes = (value: number) =>
    value < 1024
      ? value.toLocaleString() + " 字节"
      : value < 1024 * 1024
        ? Number((value / 1024).toFixed(1)) + " KiB"
        : Number((value / 1024 / 1024).toFixed(2)) + " MiB";
  const fileHint = allowFiles
    ? [
        extensions?.join("、") ?? "由服务处理文件",
        limitBytes ? "单个文件最多 " + describeBytes(limitBytes) : "",
        batchBytes ? "每批最多 " + describeBytes(batchBytes) : "",
      ]
        .filter(Boolean)
        .join(" · ")
    : undefined;
  const busy = Boolean(props.pending || submitting);
  const preparing = entries.some((entry) => !entry.attachment && !entry.error);
  const ready = entries.filter((entry) => entry.attachment);
  const selectedEntry =
    entries.find((entry) => entry.id === selected) ?? entries[0];
  const preview = tab === "text" ? text : (selectedEntry?.preview?.text ?? "");
  const previewTitle =
    tab === "text"
      ? title
      : (selectedEntry?.preview?.title ?? selectedEntry?.name ?? "");
  const previewChars = Array.from(preview);
  const addFiles = async (files: readonly File[]) => {
    if (busy || !allowFiles || !chosenBase) return;
    setError("");
    if (props.replacement && files.length + entries.length > 1) {
      setError("替换文档时请只选择一个文件，或移除当前文件后重新选择。");
      return;
    }
    if (maximum !== undefined && entries.length + files.length > maximum) {
      setError(`每次最多导入 ${maximum} 份文档。`);
      return;
    }
    if (
      batchBytes !== undefined &&
      files.reduce(
        (total, file) => total + file.size,
        entries.reduce((total, entry) => total + entry.bytes, 0),
      ) > batchBytes
    ) {
      setError(
        "本次文件总大小最多 " + describeBytes(batchBytes) + "，请分批导入。",
      );
      return;
    }
    const pending = files.map((file) => ({ file, id: crypto.randomUUID() }));
    setEntries((old) => [
      ...old,
      ...pending.map(({ id, file }) => ({
        id,
        name: file.name,
        bytes: file.size,
      })),
    ]);
    if (!selected && pending[0]) setSelected(pending[0].id);
    for (const { id, file } of pending) {
      if (controller.current.signal.aborted) return;
      try {
        const signal = controller.current.signal;
        if (
          extensions &&
          !extensions.some((ext) =>
            file.name.toLowerCase().endsWith(ext.toLowerCase()),
          )
        )
          throw new Error("当前知识库不支持该文件格式。");
        if (limitBytes !== undefined && file.size > limitBytes)
          throw new Error("单个文件最多 " + describeBytes(limitBytes) + "。");
        const attachment = await props.client.attachments.upload(
          { knowledgeBaseId: chosenBase.id, file },
          { signal },
        );
        const ref = { knowledgeBaseId: target, attachmentId: attachment.id };
        prepared.current.set(id, async () => {
          if (caps?.methods.includes("attachments.delete"))
            await props.client.attachments.delete(ref);
        });
        const result: Pick<Entry, "attachment" | "preview"> = { attachment };
        if (
          !signal.aborted &&
          !removed.current.has(id) &&
          caps?.methods.includes("documents.preview")
        )
          result.preview = await props.client.documents.preview(ref, {
            signal,
          });
        if (signal.aborted || removed.current.has(id)) {
          void prepared.current
            .get(id)?.()
            .catch(() => {});
          prepared.current.delete(id);
          continue;
        }
        setEntries((old) =>
          old.map((entry) =>
            entry.id === id ? { ...entry, ...result } : entry,
          ),
        );
      } catch (reason) {
        void prepared.current
          .get(id)?.()
          .catch(() => {});
        prepared.current.delete(id);
        if (!controller.current.signal.aborted)
          setEntries((old) =>
            old.map((entry) =>
              entry.id === id
                ? {
                    ...entry,
                    error:
                      reason instanceof Error &&
                      /[\u4e00-\u9fa5]/.test(reason.message)
                        ? reason.message
                        : errorText(reason),
                  }
                : entry,
            ),
          );
      }
    }
  };
  const fileChange = (event: ChangeEvent<HTMLInputElement>) => {
    void addFiles(Array.from(event.target.files ?? []));
    event.target.value = "";
  };
  const submit = async () => {
    setSubmitting(true);
    setError("");
    try {
      const submitOptions = (
        payload: KnowledgeImportInput | KnowledgeFileImportInput,
      ) => {
        const fingerprint = JSON.stringify(payload);
        if (receipt.current?.fingerprint !== fingerprint)
          receipt.current = { fingerprint, key: crypto.randomUUID() };
        submitted.current = new Set(
          tab === "files" ? ready.map((entry) => entry.id) : [],
        );
        return props.idempotency && caps?.idempotency
          ? { idempotencyKey: receipt.current.key }
          : {};
      };
      if (tab === "files") {
        const attachmentIds = ready.map((entry) => entry.attachment!.id);
        const payload: KnowledgeFileImportInput = {
          knowledgeBaseId: target,
          attachmentIds,
          ...(props.replacement
            ? {
                duplicatePolicy: "replace",
                replaceDocumentId: props.replacement.id,
              }
            : { duplicatePolicy: policy }),
        };
        await props.onSubmitFiles(payload, submitOptions(payload));
        return;
      }
      if (!allowText || !title.trim() || !text.trim())
        throw new Error("请提供有效的标题与正文。");
      const maxCharacters = caps?.limits?.maxDocumentCharacters;
      if (
        maxCharacters !== undefined &&
        Array.from(text).length > maxCharacters
      )
        throw new Error("正文超过知识库允许的长度，请拆分后导入。");
      const sha256 = await digestText(text);
      const payload: KnowledgeImportInput = {
        knowledgeBaseId: target,
        documents: [
          {
            title: title.trim(),
            text,
            externalId:
              props.replacement?.externalId ?? `text-sha256:${sha256}`,
            source: { mediaType: "text/plain", uri: `urn:sha256:${sha256}` },
          },
        ],
        duplicatePolicy: props.replacement ? "replace" : policy,
      };
      await props.onSubmit(payload, submitOptions(payload));
    } catch (reason) {
      submitted.current.clear();
      if (!controller.current.signal.aborted) setError(errorText(reason));
    } finally {
      if (!controller.current.signal.aborted) setSubmitting(false);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) props.onClose();
      }}
    >
      <DialogContent
        className="knowledge-ui knowledge-import-dialog"
        showCloseButton={!busy}
        onEscapeKeyDown={(event) => {
          if (busy) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (busy) event.preventDefault();
        }}
      >
        <div className="knowledge-dialog-heading">
          <span className="knowledge-icon-tile">
            <Upload />
          </span>
          <div>
            <DialogTitle>
              {props.replacement ? "替换文档" : "导入文档"}
            </DialogTitle>
            <DialogDescription>
              选择资料，确认内容后加入知识库。
            </DialogDescription>
          </div>
        </div>
        <div className="knowledge-import-target">
          <label htmlFor="knowledge-import-base">导入到</label>
          <select
            id="knowledge-import-base"
            value={target}
            disabled={busy || Boolean(props.replacement) || entries.length > 0}
            onChange={(event) => setTarget(event.target.value)}
          >
            {props.bases
              .filter(
                (base) =>
                  importModes(
                    base.capabilities,

                    props.replacement,
                  ).available,
              )
              .map((base) => (
                <option key={base.id} value={base.id}>
                  {base.name}
                </option>
              ))}
          </select>
        </div>
        <div className="knowledge-import-body">
          <div className="knowledge-import-input">
            <h3>添加资料</h3>
            <Tabs value={tab} onValueChange={setTab}>
              <TabsList variant="line">
                {allowFiles && (
                  <TabsTrigger value="files" disabled={busy}>
                    上传文件
                  </TabsTrigger>
                )}
                {allowText && (
                  <TabsTrigger value="text" disabled={busy}>
                    粘贴文本
                  </TabsTrigger>
                )}
              </TabsList>
              <TabsContent value="files">
                <div
                  className={`knowledge-dropzone ${dragging ? "is-dragging" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    if (!busy) setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setDragging(false);
                    void addFiles(Array.from(event.dataTransfer.files));
                  }}
                >
                  <Upload size={30} />
                  <p>拖入文件，或选择文件</p>
                  <span className="knowledge-muted">{fileHint}</span>
                  <input
                    ref={input}
                    type="file"
                    multiple={!props.replacement}
                    accept={extensions?.join(",")}
                    hidden
                    onChange={fileChange}
                    disabled={busy}
                  />
                  <Button
                    variant="outline"
                    type="button"
                    onClick={() => input.current?.click()}
                    disabled={busy}
                  >
                    选择文件
                  </Button>
                </div>
                <p className="knowledge-file-count">
                  已选文件 · {entries.length}
                </p>
                <div className="knowledge-file-list">
                  {entries.map((entry) => (
                    <div
                      className={`knowledge-file-entry ${selectedEntry?.id === entry.id ? "is-selected" : ""}`}
                      key={entry.id}
                    >
                      <button
                        type="button"
                        className="knowledge-file-select"
                        onClick={() => setSelected(entry.id)}
                      >
                        <FileText size={22} />
                        <span>
                          <strong>{entry.name}</strong>
                          <small>
                            {describeBytes(entry.bytes)} ·{" "}
                            {entry.error
                              ? entry.error
                              : entry.attachment && !entry.preview
                                ? "已上传"
                                : entry.preview
                                  ? "已预览"
                                  : "上传处理中…"}
                          </small>
                        </span>
                      </button>
                      {entry.error ? (
                        <AlertCircle className="knowledge-error" size={18} />
                      ) : entry.attachment ? (
                        <CheckCircle2 className="knowledge-success" size={18} />
                      ) : (
                        <LoaderCircle size={18} className="knowledge-spin" />
                      )}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`移除 ${entry.name}`}
                        disabled={busy}
                        onClick={() => {
                          removed.current.add(entry.id);
                          const abandoned = prepared.current.get(entry.id);
                          if (abandoned) {
                            prepared.current.delete(entry.id);
                            void abandoned().catch(() => {});
                          }
                          setEntries((old) =>
                            old.filter((item) => item.id !== entry.id),
                          );
                        }}
                      >
                        <X size={16} />
                      </Button>
                    </div>
                  ))}
                </div>
              </TabsContent>
              <TabsContent value="text">
                <label htmlFor="knowledge-paste-title">文档标题</label>
                <input
                  id="knowledge-paste-title"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={200}
                  disabled={busy}
                />
                <label htmlFor="knowledge-paste-text">正文</label>
                <textarea
                  id="knowledge-paste-text"
                  value={text}
                  onChange={(event) => setText(event.target.value)}
                  rows={11}
                  disabled={busy}
                  placeholder="粘贴需要入库的资料…"
                />
              </TabsContent>
            </Tabs>
            {props.replacement ? (
              <p className="knowledge-import-help">
                将替换《{props.replacement.title}》。新版本完成前保留现有内容。
              </p>
            ) : (
              <div className="knowledge-import-policy">
                <label htmlFor="knowledge-duplicate">遇到重复资料</label>
                <select
                  id="knowledge-duplicate"
                  value={policy}
                  onChange={(event) =>
                    setPolicy(event.target.value as typeof policy)
                  }
                  disabled={busy}
                >
                  <option value="skip">跳过已有资料</option>
                  <option value="reject">报告重复错误</option>
                  <option value="replace">更新重复资料</option>
                </select>
                <p>由知识库服务识别重复资料。替换指定文档请从文档操作进入。</p>
              </div>
            )}
          </div>
          <div className="knowledge-import-preview">
            <div className="knowledge-preview-heading">
              <h3>内容预览</h3>
              <p>
                {previewTitle || "尚未选择资料"}
                <span>
                  {preview
                    ? `约 ${previewChars.length.toLocaleString()} 字`
                    : ""}
                </span>
              </p>
            </div>
            <div className="knowledge-preview-paper">
              {preview ? (
                <KnowledgeDocumentView
                  showTitle
                  document={{
                    id: "preview",
                    knowledgeBaseId: target,
                    title: previewTitle || "正文",
                    text: previewChars.slice(0, 20_000).join(""),
                    state: "ready",
                  }}
                />
              ) : (
                <div className="knowledge-preview-empty">
                  <FileText size={32} />
                  <p>
                    {selectedEntry?.attachment && tab === "files"
                      ? "文件已上传。此服务将在提交后处理文件，不提供正文预览。"
                      : "添加资料后，在这里核对正文内容。"}
                  </p>
                </div>
              )}
            </div>
            {(previewChars.length > 20_000 ||
              (tab === "files" && selectedEntry?.preview?.truncated)) && (
              <p className="knowledge-muted">当前仅显示部分预览内容。</p>
            )}
            {tab === "files" &&
              selectedEntry?.preview?.warnings?.map((warning, index) => (
                <p className="knowledge-warning" key={index}>
                  {warning}
                </p>
              ))}
          </div>
        </div>
        <div className="knowledge-import-footer">
          <div>
            <p>
              {preparing
                ? "正在准备资料…"
                : `已准备 ${tab === "text" ? (text.trim() ? 1 : 0) : ready.length} 份文档`}
            </p>
            {caps?.methods.includes("jobs.list") && (
              <small>导入进度可在任务中查看。</small>
            )}
          </div>
          <div>
            {error && (
              <p className="knowledge-error" role="alert">
                {error}
              </p>
            )}
            <div className="knowledge-dialog-actions">
              <Button variant="outline" onClick={props.onClose} disabled={busy}>
                取消
              </Button>
              <Button
                onClick={() => {
                  void submit();
                }}
                disabled={
                  busy ||
                  preparing ||
                  !target ||
                  (tab === "text"
                    ? !text.trim() || !title.trim()
                    : !ready.length)
                }
              >
                {busy && <LoaderCircle className="knowledge-spin" />}
                {busy ? "提交中…" : props.replacement ? "确认替换" : "开始导入"}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
