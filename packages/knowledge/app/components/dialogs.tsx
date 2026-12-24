import { useId, useEffect, useRef, useState, type ChangeEvent } from "react";
import {
  CheckCircle2,
  FileText,
  Upload,
  X,
  LoaderCircle,
  AlertCircle,
  Database,
  ArrowRight,
} from "lucide-react";
import { Button } from "design-system/components/ui/button";
import { Input } from "design-system/components/ui/input";
import { Textarea } from "design-system/components/ui/textarea";
import { OptionsGroup, KnowledgeSelect, KnowledgeDialog } from "./layers.js";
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
  readonly locations?: readonly {
    id: string;
    label: string;
    canImport: boolean;
  }[];
  readonly defaultLocation?: string;
  readonly canImport?: boolean;
  readonly inline?: boolean;
  readonly pending?: boolean;
  readonly onClose: () => void;
  readonly onSubmit: (
    input: KnowledgeBaseCreateInput,
    importAfter: boolean,
    locationId: string,
  ) => Promise<void>;
}
export function CreateActions({
  busy,
  disabled,
  canImport = true,
  onCancel,
}: {
  busy?: boolean | undefined;
  disabled: boolean;
  canImport?: boolean | undefined;
  onCancel?: (() => void) | undefined;
}) {
  return (
    <div className="knowledge-dialog-actions knowledge-create-actions">
      {canImport && (
        <Button
          variant={onCancel ? "ghost" : "outline"}
          type="submit"
          value="create"
          disabled={disabled}
        >
          仅创建
        </Button>
      )}
      {onCancel && (
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={busy}
        >
          取消
        </Button>
      )}
      <Button
        type="submit"
        value={canImport ? "import" : "create"}
        disabled={disabled}
      >
        {busy && <LoaderCircle className="knowledge-spin" />}
        {canImport ? "创建并导入文档" : "创建知识库"}
        {canImport && !onCancel && <ArrowRight />}
      </Button>
    </div>
  );
}

export function KnowledgeBaseDialog(props: KnowledgeBaseDialogProps) {
  const id = useId();
  const [name, setName] = useState(props.base?.name ?? "");
  const [description, setDescription] = useState(props.base?.description ?? "");
  const [destination, setDestination] = useState(props.defaultLocation);
  const locations = props.locations ?? [];
  const location = destination
    ? locations.find((l) => l.id === destination)
    : locations[0];
  const changed =
    name.trim() !== (props.base?.name ?? "") ||
    description.trim() !== (props.base?.description ?? "");
  const invalid =
    !name.trim() ||
    !changed ||
    !!props.pending ||
    (!!props.locations && !location);
  const [error, setError] = useState("");
  const form = (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (invalid) return;
        setError("");
        void props
          .onSubmit(
            { name: name.trim(), description: description.trim() },
            (event.nativeEvent as SubmitEvent).submitter?.getAttribute(
              "value",
            ) === "import",
            location?.id ?? "",
          )
          .catch((reason) => setError(errorText(reason)));
      }}
    >
      <label htmlFor={id + "-base-name"}>知识库名称</label>
      <Input
        id={id + "-base-name"}
        placeholder="例如，员工手册"
        value={name}
        onChange={(event) => setName(event.target.value)}
        maxLength={200}
        required
        disabled={props.pending}
      />
      {props.locations && !location && (
        <p role="alert" className="knowledge-error">
          保存位置已不可用，请关闭窗口后重新选择。
        </p>
      )}
      {location &&
        (locations.length > 1 ? (
          <>
            <label htmlFor={id + "-location"}>保存到</label>
            <KnowledgeSelect
              id={id + "-location"}
              value={location.id}
              options={locations.map((l) => ({
                value: l.id,
                label: l.label,
              }))}
              disabled={!!props.pending}
              onChange={setDestination}
            />
          </>
        ) : (
          <div className="knowledge-save-target">
            <span>保存到</span>
            {location.label}
          </div>
        ))}
      <label htmlFor={id + "-base-description"}>
        描述 <span className="knowledge-muted">（选填）</span>
      </label>
      <Textarea
        id={id + "-base-description"}
        value={description}
        onChange={(event) => setDescription(event.target.value)}
        rows={3}
        maxLength={2000}
        disabled={props.pending}
        placeholder="简要说明收录的内容和用途"
      />
      {error && (
        <p role="alert" className="knowledge-error">
          {error}
        </p>
      )}
      {props.base ? (
        <div className="knowledge-dialog-actions">
          <Button
            type="button"
            variant="outline"
            onClick={props.onClose}
            disabled={props.pending}
          >
            取消
          </Button>
          <Button type="submit" disabled={invalid}>
            保存修改
          </Button>
        </div>
      ) : (
        <CreateActions
          busy={props.pending}
          disabled={invalid}
          canImport={location?.canImport ?? props.canImport}
          onCancel={props.inline ? undefined : props.onClose}
        />
      )}
      {props.inline && (
        <Button
          className="knowledge-empty-manage"
          type="button"
          variant="ghost"
          onClick={props.onClose}
          disabled={props.pending}
        >
          管理知识库
        </Button>
      )}
    </form>
  );
  if (props.inline) return form;
  return (
    <KnowledgeDialog
      className="knowledge-base-dialog"
      title={props.base ? "编辑知识库" : "新建知识库"}
      icon={<Database />}
      dismissOnBackdrop={!changed}
      busy={props.pending}
      onClose={props.onClose}
    >
      {form}
    </KnowledgeDialog>
  );
}

export interface KnowledgeImportDialogProps {
  readonly connectionName: string;
  readonly created: boolean;
  readonly base: KnowledgeBase;
  readonly replacement?: KnowledgeDocument;
  readonly files?: readonly File[] | undefined;
  readonly text?: string | undefined;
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
  const id = useId();
  const { id: target, capabilities: caps } = props.base;
  const [preferredTab, setTab] = useState(
    props.text !== undefined ? "text" : "files",
  );
  const [entries, setEntries] = useState<Entry[]>([]);
  const [selected, setSelected] = useState("");
  const initialTitle =
    props.replacement?.title ?? (props.text ? "知识库使用示例" : "未命名文本");
  const [title, setTitle] = useState(initialTitle);
  const [text, setText] = useState(props.text ?? "");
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
    // Defer until mounted so a StrictMode remount cannot enqueue files twice.
    const files = props.files;
    if (files?.length)
      queueMicrotask(() => {
        if (!operation.signal.aborted) void addFiles(files);
      });
    return () => {
      operation.abort();
      for (const [id, discard] of prepared.current)
        if (!submitted.current.has(id)) void discard().catch(() => {});
      prepared.current.clear();
    };
  }, []);
  const { allowFiles, allowText } = importModes(caps, props.replacement);
  const tab =
    allowFiles && (preferredTab === "files" || !allowText) ? "files" : "text";
  const maximum = caps.limits?.maxImportDocuments;
  const extensions = allowFiles ? caps.fileExtensions : undefined;
  const limitBytes = caps.limits?.maxAttachmentBytes;
  const batchBytes = caps.limits?.maxBatchBytes;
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
  const [previewText, setPreviewText] = useState(false);
  const showPreview =
    tab === "text"
      ? previewText && !!text.trim()
      : !!preview || !!selectedEntry?.preview?.warnings?.length;
  const previewTitle =
    tab === "text"
      ? title
      : (selectedEntry?.preview?.title ?? selectedEntry?.name ?? "");
  const previewChars = Array.from(preview);
  const addFiles = async (files: readonly File[]) => {
    if (busy || !allowFiles) return;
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
          { knowledgeBaseId: target, file },
          { signal },
        );
        const ref = { knowledgeBaseId: target, attachmentId: attachment.id };
        prepared.current.set(id, async () => {
          if (caps.methods.includes("attachments.delete"))
            await props.client.attachments.delete(ref);
        });
        const result: Pick<Entry, "attachment" | "preview"> = { attachment };
        if (
          !signal.aborted &&
          !removed.current.has(id) &&
          caps.methods.includes("documents.preview")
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
        return props.idempotency && caps.idempotency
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
      const maxCharacters = caps.limits?.maxDocumentCharacters;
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
    <KnowledgeDialog
      className={`knowledge-import-dialog ${showPreview ? "with-preview" : ""}`}
      icon={<Upload />}
      title={props.replacement ? "替换文档" : "导入文档"}
      description={
        <>
          <span>导入到「{props.base.name}」</span> · {props.connectionName}
          {props.created && <span className="knowledge-badge">已创建</span>}
        </>
      }
      dismissOnBackdrop={
        !entries.length && !text.trim() && title === initialTitle
      }
      busy={busy}
      onClose={props.onClose}
    >
      <div className="knowledge-import-body">
        <div className="knowledge-import-input">
          <Tabs value={tab} onValueChange={setTab}>
            {allowFiles && allowText && (
              <TabsList variant="line">
                <TabsTrigger value="files" disabled={busy}>
                  上传文件
                </TabsTrigger>
                <TabsTrigger value="text" disabled={busy}>
                  粘贴文本
                </TabsTrigger>
              </TabsList>
            )}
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
              {entries.length > 0 && (
                <p className="knowledge-file-count">
                  已选文件 · {entries.length}
                </p>
              )}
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
              <label htmlFor={id + "-paste-title"}>文档标题</label>
              <Input
                id={id + "-paste-title"}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                maxLength={200}
                disabled={busy}
              />
              <div className="knowledge-text-heading">
                <label htmlFor={id + "-paste-text"}>正文</label>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={!text.trim() || busy}
                  aria-expanded={showPreview}
                  onClick={() => setPreviewText(!previewText)}
                >
                  {showPreview ? "收起预览" : "预览正文"}
                </Button>
              </div>
              <Textarea
                id={id + "-paste-text"}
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
              <OptionsGroup title="更多选项">
                <label htmlFor={id + "-duplicate"}>遇到重复资料</label>
                <KnowledgeSelect
                  id={id + "-duplicate"}
                  value={policy}
                  onChange={(v) => setPolicy(v as typeof policy)}
                  disabled={busy}
                  options={[
                    { value: "skip", label: "跳过已有资料" },
                    { value: "reject", label: "报告重复错误" },
                    { value: "replace", label: "更新重复资料" },
                  ]}
                />
                <p>由知识库服务识别重复资料。替换指定文档请从文档操作进入。</p>
              </OptionsGroup>
            </div>
          )}
        </div>
        {showPreview ? (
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
        ) : null}
      </div>
      <div className="knowledge-import-footer">
        <div>
          <p role="status">
            {tab === "text"
              ? `${previewChars.length.toLocaleString()} 字`
              : preparing
                ? "正在准备资料…"
                : ready.length
                  ? `已准备 ${ready.length} 份文档`
                  : null}
          </p>
        </div>
        <div>
          {error && (
            <p className="knowledge-error" role="alert">
              {error}
            </p>
          )}
          <div className="knowledge-dialog-actions">
            <Button variant="outline" onClick={props.onClose} disabled={busy}>
              {props.created ? "稍后导入" : "取消"}
            </Button>
            <Button
              onClick={() => {
                void submit();
              }}
              disabled={
                busy ||
                preparing ||
                !target ||
                (tab === "text" ? !text.trim() || !title.trim() : !ready.length)
              }
            >
              {busy && <LoaderCircle className="knowledge-spin" />}
              {busy ? "提交中…" : props.replacement ? "确认替换" : "开始导入"}
            </Button>
          </div>
        </div>
      </div>
    </KnowledgeDialog>
  );
}
