import { useRef, useState } from "react";
import { ArrowRight, Folder } from "lucide-react";
import { Button } from "design-system/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "design-system/components/ui/dialog";
import { SegmentedControl } from "design-system/components/segmented-control";
import { Input } from "design-system/components/ui/input";
import { Textarea } from "design-system/components/ui/textarea";
import { openSystemDialog } from "@/api/native";
import {
  api,
  DEFAULT_PROJECT_IMAGES,
  type ProjectTemplate,
  type ProjectImages,
  type FolderChoice,
  type ProjectDetail,
} from "@/api/applications/projects";
import { ProjectImagePicker } from "../components/project-image-picker";
import { folderPresentation } from "./project-folder";

export const CreateApplicationDialog = ({
  defaultDirectory,
  onCreated,
  onClose,
}: {
  defaultDirectory: string;
  onCreated(project: ProjectDetail): void;
  onClose(): void;
}) => {
  const [name, setName] = useState("");
  const [edited, setEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [template, setTemplate] = useState<ProjectTemplate>("data");
  const [images, setImages] = useState<ProjectImages>(DEFAULT_PROJECT_IMAGES);
  const [reading, setReading] = useState(false);
  const [folder, setFolder] = useState<FolderChoice>();
  const [error, setError] = useState("");
  const [folderError, setFolderError] = useState("");
  const [busy, setBusy] = useState<"picking" | "creating" | null>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const location = folderPresentation(folder, defaultDirectory, name);
  const existing = folder?.kind === "project";
  const issue = folderError || error || ((edited || name) && location.error);
  const choose = async () => {
    if (busy || reading) return;
    setBusy("picking");
    setError("");
    try {
      const selection = await openSystemDialog({
        directory: true,
        multiple: false,
        title: "选择项目文件夹",
        defaultPath: folder?.path || defaultDirectory || undefined,
      });
      const path = Array.isArray(selection) ? selection[0] : selection;
      if (!path) return;
      const next = await api.inspectFolder(path);
      setFolderError("");
      setFolder(next);
      if (!edited) setName(next.kind === "empty" ? (next.path.split(/[\\/]/).pop()?.slice(0, 32) ?? "") : "");
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(null);
    }
  };
  const submit = async () => {
    if (busy || reading || location.error || folderError) return;
    setError("");
    setBusy("creating");
    try {
      const project = existing
        ? await api.open(folder)
        : await api.create({ name: name.trim(), description: description.trim(), template, ...images, folder });
      onCreated(project);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setBusy(null);
    }
  };
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy && !reading) onClose();
      }}
    >
      <DialogContent
        className="max-h-[90dvh] overflow-y-auto rounded-2xl sm:max-w-[456px]"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          nameInput.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{existing ? "打开项目" : "创建应用"}</DialogTitle>
          <DialogDescription className="sr-only">选择已有项目，或填写名称并选择位置创建应用。</DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-5 text-[13px]"
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <fieldset className="grid min-w-0 gap-4" disabled={!!busy || reading}>
            {!existing && (
              <ProjectImagePicker value={images} onChange={setImages} onReading={setReading}>
                <label className="grid min-w-0 flex-1 gap-2 font-medium">
                  应用名称
                  <Input
                    ref={nameInput}
                    name="appname"
                    value={name}
                    maxLength={32}
                    placeholder="给应用起个名字"
                    autoComplete="off"
                    required
                    aria-invalid={!!(edited || name) && !!location.error}
                    className="h-10 font-normal"
                    onChange={(e) => {
                      setName(e.target.value);
                      setEdited(true);
                      setError("");
                    }}
                  />
                </label>
              </ProjectImagePicker>
            )}
            {!existing && (
              <div className="grid min-w-0 gap-2">
                <span className="font-medium">应用模板</span>
                <SegmentedControl<ProjectTemplate>
                  label="应用模板"
                  options={{ data: "数据管理", chat: "AI 对话" }}
                  value={template}
                  onChange={setTemplate}
                  disabled={!!busy || reading}
                />
                <p className="text-xs leading-[18px] text-muted-foreground" aria-live="polite">
                  {template === "data"
                    ? "待办清单，使用独立的应用数据存储。"
                    : "对话助手，使用宿主聊天、模型和应用工作区。"}
                </p>
              </div>
            )}
            <div className="grid min-w-0 gap-2">
              <span className="font-medium">项目文件夹</span>
              <div className="flex h-10 min-w-0 items-center gap-2 rounded-lg border border-input bg-background pr-1 pl-3 shadow-xs">
                <Folder className="size-4 shrink-0 text-muted-foreground" />
                <span
                  className="min-w-0 flex-1 truncate text-left text-muted-foreground"
                  dir="rtl"
                  title={location.target}
                >
                  <bdi dir="ltr">{location.target || "默认项目目录"}</bdi>
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  className="h-[30px] text-xs"
                  loading={busy === "picking"}
                  onClick={() => void choose()}
                >
                  选择文件夹
                </Button>
              </div>
              <p
                className={
                  issue ? "text-xs break-all text-destructive" : "text-xs leading-[18px] text-muted-foreground"
                }
                aria-live="polite"
              >
                {issue || location.hint}
              </p>
            </div>
            {!existing && (
              <label className="grid gap-2">
                <span className="font-medium">
                  应用描述<span className="ml-2 text-xs font-normal text-muted-foreground">选填</span>
                </span>
                <Textarea
                  name="description"
                  value={description}
                  className="h-[73px] resize-none"
                  rows={2}
                  maxLength={140}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="简单描述这个应用的用途"
                />
              </label>
            )}
          </fieldset>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={!!busy || reading}>
              取消
            </Button>
            <Button
              type="submit"
              loading={busy === "creating"}
              disabled={!!location.error || !!busy || reading || !!folderError}
            >
              {existing ? "打开项目" : "创建并编辑"}
              <ArrowRight size={15} />
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
