import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { ApplicationChatSession } from "@mewvis/plugin-sdk/chat";
import { PluginReviewSummary } from "@/workbench/plugin-review";
import { toast } from "sonner";
import {
  ArrowLeft,
  FolderOpen,
  History,
  PanelRightOpen,
  PanelRightClose,
  Code2,
  Columns2,
  GripVertical,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Monitor,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  errorText,
  projectContext,
  type DeveloperSessionOptions,
  type ProjectAssistant,
  createProjectAssistant,
} from "./assistant/client";
import { Busy, Empty, ErrorNotice, Modal } from "./components";
import { CodeEditor } from "./code-editor";
import { FileTree } from "./file-tree";
import { PaneResizer } from "./pane-resizer";
import { AssistantChat } from "./assistant/chat";
import { AssistantHistory } from "./assistant/history";
import { getVersionNumber, VersionsDialog } from "./versions-dialog";
import { api, REQUIRED_FILES, STYLE_ENTRY } from "@/api/applications/projects";
import type { BuildArtifact, Diagnostic, ProjectDetail, SourceFile } from "@/api/applications/projects";

import { useNavigate, useParams } from "react-router";
import { ProjectView } from "./preview";
import { ProjectIcon } from "../components/application-icon";
import { ProjectImagesDialog } from "../components/project-images-dialog";
import { applicationPlugins, usePluginCatalogStore } from "@/workbench/plugin-catalog";
import { projectKey } from "../catalog";
import { useApplicationCatalogStore } from "../catalog-store";
import "./styles.css";

const workspaceLayouts = [
  { value: "code", label: "代码", icon: Code2 },
  { value: "both", label: "分屏", icon: Columns2 },
  { value: "preview", label: "预览", icon: Monitor },
] as const;
type WorkspaceLayout = (typeof workspaceLayouts)[number]["value"];

const filesWidthBounds = (width: number) => {
  const availableWidth = width || 540;
  const reservedWidth = availableWidth > 420 ? 246 : 48;
  return {
    min: 140,
    max: Math.max(140, Math.min(360, availableWidth - reservedWidth)),
  };
};
const assistantWidthBounds = (width: number) => ({
  min: 320,
  max: Math.max(320, Math.min(640, (width || 1046) - 406)),
});

function Editor({
  initial,
  session,
  sessionError,
  assistant,
  home,
  retryChat,
  changeChat,
}: {
  initial: ProjectDetail;
  session?: ApplicationChatSession;
  sessionError: string;
  assistant: ProjectAssistant;
  home(): void;
  retryChat(): void;
  changeChat(options: DeveloperSessionOptions): Promise<void>;
}) {
  const [showAssistant, setShowAssistant] = useState(true);
  const [pinOnSave, setPinOnSave] = useState(false);
  const directory = useApplicationCatalogStore(
    (state) => state.projects.find((item) => item.id === initial.id)?.directory,
  );
  const pinned = useApplicationCatalogStore((state) => state.pins?.includes(projectKey(initial.id)));
  const [project, setProject] = useState(initial);
  const [path, setPath] = useState(initial.files.includes(initial.entry) ? initial.entry : initial.files[0]);
  const [source, setSource] = useState<SourceFile | null>(null);
  const [value, setValue] = useState("");
  const [artifact, setArtifact] = useState<BuildArtifact | null>(null);
  const [runtimeError, setRuntimeError] = useState("");
  const [diagnostics, setDiagnostics] = useState<Diagnostic[]>([]);
  const [pending, setPending] = useState("");
  const [aiBusy, setAiBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [layoutMode, setLayoutMode] = useState<WorkspaceLayout>("preview");
  const [filesExpanded, setFilesExpanded] = useState(true);
  const [codeRatio, setCodeRatio] = useState(64);
  const [filesWidth, setFilesWidth] = useState(180);
  const [assistantWidth, setAssistantWidth] = useState<number | null>(null);
  const [resizing, setResizing] = useState<"workspace" | "files" | "assistant" | null>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const codeWorkspaceRef = useRef<HTMLElement>(null);
  const filesRef = useRef<HTMLElement>(null);
  const assistantRef = useRef<HTMLElement>(null);
  const [modal, setModal] = useState<"file" | "versions" | "reload" | "delete" | "save" | "location" | "images" | null>(
    null,
  );
  const [newPath, setNewPath] = useState("");
  const [review, setReview] = useState<Awaited<ReturnType<typeof api.inspectPlugin>>>();
  const [saveError, setSaveError] = useState("");
  const live = useRef(true);
  const action = useRef("");
  const current = useRef({ project, source, value, path, artifact });
  current.current = { project, source, value, path, artifact };
  const dirty = !!source && source.content !== value;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  function update(next: ProjectDetail) {
    current.current.project = next;
    setProject(next);
  }
  async function loadFile(name: string, force = false) {
    const file = await api.file(initial.id, name);
    if (!live.current || current.current.path !== name || (dirtyRef.current && !force)) return;
    current.current.source = file;
    current.current.value = file.content;
    dirtyRef.current = false;
    setSource(file);
    setSaveError("");
    setValue(file.content);
  }

  // Serialize writes while allowing typing to continue during autosave.
  const writes = useRef(Promise.resolve());
  const saveSource = (notify = false) => {
    const task = writes.current.then(async () => {
      const { path, source, value } = current.current;
      if (!dirtyRef.current || !source || source.path !== path) return;
      const next = await api.write(initial.id, path, value, source.revision);
      if (current.current.source !== source) return;
      const file = { ...source, content: value, revision: next.revision };
      current.current.source = file;
      dirtyRef.current = current.current.value !== value;
      // A queued last edit may still need this revision after route unmount.
      current.current.project = next;
      if (!live.current) return;
      setSaveError("");
      setSource(file);
      update(next);
      if (notify) toast.success("源码已保存。");
    });
    writes.current = task.catch((error) => {
      if (live.current) setSaveError(errorText(error));
    });
    return task;
  };
  useEffect(() => {
    if (!dirty || pending || aiBusy || saveError) return;
    const timer = setTimeout(() => {
      void saveSource().catch((err) => toast.error(errorText(err), { id: "app-project-autosave" }));
    }, 700);
    return () => clearTimeout(timer);
  }, [dirty, value, path, aiBusy, pending, saveError]);
  useEffect(() => {
    const confirmExit = (event: BeforeUnloadEvent) => {
      if (!dirtyRef.current) return;
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", confirmExit);
    return () => window.removeEventListener("beforeunload", confirmExit);
  }, []);
  async function refresh() {
    const next = await api.project(initial.id);
    if (!live.current) return;
    const previous = current.current.project;
    if (next.revision < previous.revision) return;
    update(next);
    if (next.revision !== previous.revision || current.current.source?.revision !== next.revision) {
      if (dirtyRef.current)
        toast.warning("AI 已更新项目。你的本地修改仍保留，请先处理保存冲突。", {
          id: "app-project-source-conflict",
        });
      else {
        const nextPath = next.files.includes(current.current.path) ? current.current.path : next.files[0];
        if (nextPath !== current.current.path) setPath(nextPath);
        else await loadFile(nextPath);
      }
    }
    // Keep the last working frame during edits. Only transfer a new bundle once.
    if (!next.hasDraftBuild || current.current.artifact?.sourceRevision === next.revision) return;
    const built = await api.artifact(initial.id, "draft");
    if (live.current && built && built.sourceRevision === current.current.project.revision) {
      setDiagnostics([]);
      setArtifact(built);
    }
  }
  async function perform(label: string, callback: () => Promise<void>) {
    if (action.current) return;
    action.current = label;
    setPending(label);
    try {
      await callback();
    } catch (value) {
      if (live.current) toast.error(errorText(value), { duration: 3000 });
    } finally {
      action.current = "";
      if (live.current) setPending("");
    }
  }
  async function rebuildPreview() {
    await saveSource();
    const result = await api.build(initial.id);
    update(result.project);
    setDiagnostics(result.diagnostics);
    if (!result.ok) {
      setModal(null);
      if (layoutMode === "code") setLayoutMode("both");
    }
    setArtifact(result.ok ? await api.artifact(initial.id, "draft") : null);
    return result.ok;
  }
  const build = () =>
    perform("正在构建…", async () => {
      if (await rebuildPreview()) toast.success("应用预览已更新。");
      else toast.error("构建未通过，请按错误位置修复源码。", { duration: 3000 });
    });
  const saveVersion = (createNew = false) =>
    perform(createNew ? "正在创建新版本…" : "正在保存版本…", async () => {
      if (!(await rebuildPreview())) throw new Error("预览更新失败，版本未保存。请先修复下面的错误。");
      const isNewVersion = createNew || !current.current.project.savedVersionId;
      const next = createNew ? await api.createVersion(initial.id) : await api.save(initial.id);
      const file = current.current.source;
      if (file?.revision === next.revision) {
        const savedFile = { ...file, savedContent: file.content };
        current.current.source = savedFile;
        setSource(savedFile);
      }
      update(next);
      const store = useApplicationCatalogStore.getState();
      if (pinOnSave && !createNew && !store.pins?.includes(projectKey(next.id))) {
        store.savePreferences({
          pins: [
            projectKey(next.id),
            ...(store.pins ?? applicationPlugins(usePluginCatalogStore.getState().items).map((app) => app.id)),
          ],
        });
      }
      setPinOnSave(false);
      void store.loadProjects();
      if (!createNew) setModal(null);
      toast.success(
        isNewVersion ? `已创建版本 ${getVersionNumber(next)}。` : `版本 ${getVersionNumber(next)} 已保存。`,
      );
    });
  const restoreVersion = (versionId: string) =>
    perform("正在更新内容…", async () => {
      const restoringCurrent = versionId === current.current.project.savedVersionId;
      const next = await api.restore(project.id, versionId, current.current.project.revision);
      dirtyRef.current = false;
      update(next);
      void useApplicationCatalogStore.getState().loadProjects();
      const nextPath = next.files.includes(path) ? path : next.files[0];
      if (nextPath !== path) {
        setSource(null);
        setPath(nextPath);
      } else await loadFile(nextPath, true);
      setDiagnostics([]);
      setArtifact(await api.artifact(project.id, "draft"));
      setModal(null);
      toast.success(
        restoringCurrent
          ? `内容已还原到版本 ${getVersionNumber(next)}。`
          : `已切换到版本 ${getVersionNumber(next)}，内容已更新。`,
      );
    });
  const beforeSend = useRef<() => Promise<void>>(async () => {});
  beforeSend.current = async () => {
    if (action.current) throw new Error("请等待当前操作完成。");
    await saveSource();
    const next = await api.project(initial.id);
    update(next);
    const result = await session!.setContext({
      requestContext: projectContext(next, {
        currentFile: current.current.path,
        diagnostics: diagnostics.slice(0, 10),
        previewRevision: artifact?.sourceRevision,
        runtimeError: artifact?.sourceRevision === next.revision ? runtimeError.slice(0, 1200) : undefined,
      }),
    });
    if (!result.ok) throw new Error(result.error);
  };
  const guarded = useMemo(
    () =>
      session && {
        ...session,
        async send(input: Parameters<ApplicationChatSession["send"]>[0]) {
          await beforeSend.current();
          return session.send(input);
        },
      },
    [session],
  );
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      if (dirtyRef.current) void saveSource().catch((err) => toast.error(errorText(err)));
    };
  }, []);
  useEffect(() => {
    let active = true;
    setSource(null);
    void api
      .file(initial.id, path)
      .then((file) => {
        if (active) {
          current.current.source = file;
          setSaveError("");
          current.current.value = file.content;
          dirtyRef.current = false;
          setSource(file);
          setValue(file.content);
        }
      })
      .catch((value) => {
        if (active) toast.error(errorText(value), { duration: 3000 });
      });
    return () => {
      active = false;
    };
  }, [initial.id, path]);

  useEffect(() => {
    let active = true;
    const openPreview = async () => {
      if (!initial.hasDraftBuild) {
        const result = await api.build(initial.id);
        if (!active) return;
        update(result.project);
        setDiagnostics(result.diagnostics);
        if (!result.ok) return;
      }
      const currentBuild = await api.artifact(initial.id, "draft");
      if (active) setArtifact(currentBuild);
    };
    void openPreview().catch((err) => {
      if (active) toast.error(errorText(err));
    });
    return () => {
      active = false;
    };
  }, [initial.id]);
  useEffect(() => {
    if (!session) return;
    let wasBusy = false;
    let polling = false;
    const observe = () => {
      const snapshot = session.getSnapshot();
      const busy =
        !!snapshot.activeTaskId ||
        ["preparing", "submitting", "running", "waiting", "paused", "pausing", "stopping"].includes(snapshot.phase);
      setAiBusy(busy);
      if (wasBusy && !busy && !action.current)
        void refresh().catch((value) => {
          if (live.current) toast.error(errorText(value), { duration: 3000 });
        });
      wasBusy = busy;
    };
    observe();
    const detach = session.subscribe(observe);
    const timer = setInterval(() => {
      if (wasBusy && !polling && !action.current) {
        polling = true;
        void refresh()
          .catch((value) => {
            if (live.current) toast.error(errorText(value), { duration: 3000 });
          })
          .finally(() => {
            polling = false;
          });
      }
    }, 1800);
    return () => {
      detach();
      clearInterval(timer);
    };
  }, [session]);
  const switchFile = (name: string) =>
    perform("正在保存源码…", async () => {
      await saveSource();
      setPath(name);
    });
  const navigate = (callback: () => void) =>
    perform("正在保存源码…", async () => {
      await saveSource();
      callback();
    });
  const disabled = !!pending || aiBusy;
  const versionNumber = getVersionNumber(project);
  const hasUnsavedChanges =
    !project.savedVersionId ||
    (source?.path === path && source.revision === project.revision
      ? project.changedFiles.some((name) => name !== path) || value !== source.savedContent
      : project.changedFiles.length > 0 || dirty);
  return (
    <div className="wk-editor-shell">
      <header className="wk-header" aria-label="应用项目">
        <button
          type="button"
          className="wk-back"
          onClick={() => void navigate(home)}
          disabled={!!pending}
          aria-label="返回应用"
        >
          <ArrowLeft />
          <span>应用</span>
        </button>
        <span className="wk-header-divider" aria-hidden />
        <button
          type="button"
          aria-label="更换图标和封面"
          title="更换图标和封面"
          disabled={!!pending || project.manifest?.headless}
          className="shrink-0 rounded-md hover:ring-2 hover:ring-primary/35"
          onClick={() =>
            void perform("正在保存…", async () => {
              await saveSource();
              setModal("images");
            })
          }
        >
          <ProjectIcon className="size-[26px]" project={project} />
        </button>
        <strong className="wk-header-name" title={project.name}>
          {project.name}
        </strong>
        <button
          type="button"
          className="wk-icon-button wk-location"
          aria-label="项目位置"
          title="项目位置"
          onClick={() => setModal("location")}
        >
          <FolderOpen />
        </button>
        <span className="wk-save-indicator">
          {dirty && saveError
            ? "源码未保存"
            : dirty
              ? "正在保存源码…"
              : versionNumber && !hasUnsavedChanges
                ? `已保存 V${versionNumber}`
                : "项目已保存"}
        </span>
        <button
          type="button"
          className="wk-button wk-versions"
          aria-label="版本管理"
          title="版本管理"
          aria-haspopup="dialog"
          onClick={() => setModal("versions")}
          disabled={disabled}
        >
          <History />
          <span>版本</span>
        </button>
        {project.manifest?.publishable && project.savedVersionId && (
          <button
            type="button"
            className="wk-button"
            disabled={disabled || !!hasUnsavedChanges}
            title="发布已保存版本到本机插件库"
            onClick={() => void perform("正在读取插件…", async () => setReview(await api.inspectPlugin(project.id)))}
          >
            发布插件
          </button>
        )}
        <button
          type="button"
          className="wk-button is-primary"
          disabled={disabled || !hasUnsavedChanges}
          onClick={() => {
            setPinOnSave(false);
            setModal("save");
          }}
        >
          {versionNumber ? "保存版本" : "保存到应用库"}
        </button>
      </header>
      <div
        className={`wk-editor ${showAssistant ? "" : "is-assistant-hidden"} is-layout-${layoutMode} ${expanded ? "is-preview-expanded" : ""} ${resizing ? "is-resizing" : ""}`}
        ref={editorRef}
        style={
          assistantWidth === null
            ? undefined
            : ({
                "--wk-assistant-width": `${assistantWidth}px`,
              } as CSSProperties)
        }
      >
        <main className="wk-workspace">
          <header className="wk-preview-header" aria-label="应用预览操作">
            <div className="wk-layout-switch" role="group" aria-label="工作区显示方式">
              {workspaceLayouts.map(({ value, label, icon: Icon }) => (
                <button
                  key={value}
                  type="button"
                  aria-label={label}
                  title={label}
                  aria-pressed={expanded ? value === "preview" : layoutMode === value}
                  aria-controls="wk-workspace-content"
                  onClick={() => {
                    setExpanded(false);
                    setLayoutMode(value);
                  }}
                >
                  <Icon aria-hidden="true" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            <div className="wk-preview-actions">
              <button
                className="wk-icon-button"
                aria-label="更新预览"
                title="更新预览"
                disabled={disabled || !source}
                onClick={() => void build()}
              >
                <RefreshCw className={pending === "正在构建…" ? "wk-spin" : ""} />
              </button>
              {!expanded && (
                <button
                  className="wk-icon-button"
                  onClick={() => setShowAssistant(!showAssistant)}
                  aria-label={showAssistant ? "收起 AI 助手" : "展开 AI 助手"}
                  title={showAssistant ? "收起 AI 助手" : "展开 AI 助手"}
                >
                  {showAssistant ? <PanelRightClose /> : <PanelRightOpen />}
                </button>
              )}
            </div>
          </header>
          <div
            id="wk-workspace-content"
            className={`wk-workspace-content ${resizing === "workspace" ? "is-resizing" : ""}`}
            ref={workspaceRef}
            style={{ "--wk-code-width": `${codeRatio}%` } as CSSProperties}
          >
            <section
              id="wk-code-workspace"
              className={`wk-code-workspace ${filesExpanded ? "is-files-expanded" : ""}`}
              ref={codeWorkspaceRef}
              style={{ "--wk-files-width": `${filesWidth}px` } as CSSProperties}
            >
              <aside id="wk-project-files" className="wk-files" aria-label="项目文件" ref={filesRef}>
                <header>
                  <h2>项目文件</h2>
                  <button
                    className="wk-icon-button"
                    aria-label="新建源码文件"
                    title="新建文件"
                    disabled={disabled}
                    onClick={() => {
                      setNewPath("");
                      setModal("file");
                    }}
                  >
                    <Plus aria-hidden="true" />
                  </button>
                </header>
                <FileTree
                  files={project.files}
                  selected={path}
                  disabled={disabled}
                  select={(name) => void switchFile(name)}
                />
                <p>修改后可保存并更新预览</p>
              </aside>
              <PaneResizer
                className="wk-files-resizer"
                label="调整文件树宽度"
                paneRef={filesRef}
                containerRef={codeWorkspaceRef}
                getBounds={filesWidthBounds}
                defaultWidth={180}
                side="right"
                onResize={setFilesWidth}
                onReset={() => setFilesWidth(180)}
                onResizingChange={(active) => setResizing(active ? "files" : null)}
              />
              <section className="wk-source">
                <header className="wk-code-toolbar">
                  <button
                    type="button"
                    className="wk-icon-button wk-file-toggle"
                    aria-label={filesExpanded ? "折叠文件树" : "展开文件树"}
                    title={filesExpanded ? "折叠文件树" : "展开文件树"}
                    aria-expanded={filesExpanded}
                    aria-controls="wk-project-files"
                    onClick={() => setFilesExpanded(!filesExpanded)}
                  >
                    {filesExpanded ? <PanelLeftClose aria-hidden="true" /> : <PanelLeftOpen aria-hidden="true" />}
                  </button>
                  <div className="wk-file-tabs">
                    <button className="is-active" aria-label={`当前文件 ${path}`}>
                      <span>{path}</span>
                      {dirty && <span className="wk-dirty-dot" />}
                    </button>
                    {path !== STYLE_ENTRY && project.files.includes(STYLE_ENTRY) && (
                      <button disabled={disabled} onClick={() => void switchFile(STYLE_ENTRY)}>
                        styles.css
                      </button>
                    )}
                  </div>
                  <div className="wk-code-actions">
                    <button
                      className="wk-icon-button"
                      disabled={disabled || !dirty}
                      aria-label="保存源码"
                      title="保存源码 · ⌘/Ctrl S"
                      onClick={() =>
                        void perform("正在保存源码…", async () => {
                          await saveSource(true);
                        })
                      }
                    >
                      <Save />
                    </button>
                    <button
                      className="wk-icon-button"
                      disabled={disabled}
                      aria-label="重新读取源码"
                      title="重新读取源码"
                      onClick={() => setModal("reload")}
                    >
                      <RefreshCw />
                    </button>
                    <button
                      className="wk-icon-button"
                      disabled={disabled || path === project.entry || REQUIRED_FILES.includes(path)}
                      aria-label="删除当前文件"
                      title="删除当前文件"
                      onClick={() => setModal("delete")}
                    >
                      <Trash2 />
                    </button>
                  </div>
                </header>
                {source ? (
                  <CodeEditor
                    value={value}
                    path={path}
                    onChange={(next) => {
                      setSaveError("");
                      current.current.value = next;
                      dirtyRef.current = source.content !== next;
                      setValue(next);
                    }}
                    disabled={disabled}
                    save={() =>
                      void perform("正在保存源码…", async () => {
                        await saveSource(true);
                      })
                    }
                    build={() => void build()}
                  />
                ) : (
                  <Busy text="正在读取源码…" />
                )}
              </section>
            </section>
            <div
              className="wk-workspace-resizer"
              role="separator"
              aria-label="调整代码与预览宽度"
              aria-orientation="vertical"
              aria-valuemin={40}
              aria-valuemax={75}
              aria-valuenow={Math.round(codeRatio)}
              tabIndex={0}
              onPointerDown={(event) => {
                if (event.button !== 0 || !event.isPrimary) return;
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                setResizing("workspace");
              }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
                const rect = workspaceRef.current?.getBoundingClientRect();
                if (rect && rect.width > 6) {
                  const ratio = ((event.clientX - rect.left) / rect.width) * 100;
                  setCodeRatio(Math.max(40, Math.min(75, ratio)));
                }
              }}
              onPointerUp={(event) => {
                if (event.currentTarget.hasPointerCapture(event.pointerId))
                  event.currentTarget.releasePointerCapture(event.pointerId);
                setResizing(null);
              }}
              onLostPointerCapture={() => setResizing(null)}
              onDoubleClick={() => setCodeRatio(64)}
              onKeyDown={(event) => {
                const next =
                  event.key === "ArrowLeft"
                    ? codeRatio - 5
                    : event.key === "ArrowRight"
                      ? codeRatio + 5
                      : event.key === "Home"
                        ? 40
                        : event.key === "End"
                          ? 75
                          : null;
                if (next !== null) {
                  event.preventDefault();
                  setCodeRatio(Math.max(40, Math.min(75, next)));
                }
              }}
            >
              <GripVertical aria-hidden="true" />
            </div>
            <section className="wk-runtime">
              <div className="wk-runtime-surface">
                {diagnostics.length > 0 ? (
                  <div className="wk-diagnostics" role="alert">
                    <h3>应用预览未能生成</h3>
                    <p>把这些问题告诉 AI，继续修复应用。</p>
                    {diagnostics.map((item, index) => (
                      <button
                        key={index}
                        onClick={() => {
                          setExpanded(false);
                          setLayoutMode((mode) => (mode === "preview" ? "both" : mode));
                          void switchFile(item.file);
                        }}
                      >
                        <strong>
                          {item.file}:{item.line}:{item.column}
                        </strong>
                        <span>{item.message}</span>
                      </button>
                    ))}
                  </div>
                ) : artifact ? (
                  <ProjectView artifact={artifact} onRuntimeError={setRuntimeError} />
                ) : (
                  <Empty
                    title={aiBusy ? "AI 正在更新应用" : "正在准备预览"}
                    icon={<Sparkles className="wk-empty-icon" aria-hidden="true" />}
                  >
                    {aiBusy ? "预览准备好后，就可以在这里直接试用。" : "编辑源码后，点击上方更新预览。"}
                  </Empty>
                )}
                <button
                  className="wk-icon-button wk-preview-expand"
                  aria-label={expanded ? "收起预览" : "展开预览"}
                  title={expanded ? "收起预览" : "展开预览"}
                  aria-pressed={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
                </button>
              </div>
            </section>
          </div>

          <div className="wk-statusbar">
            {dirty && saveError ? (
              <button
                title={saveError}
                className="text-destructive"
                onClick={() => void perform("正在保存源码…", () => saveSource(true))}
              >
                保存失败，点击重试
              </button>
            ) : (
              <span>
                {diagnostics.length
                  ? "构建未通过"
                  : dirty || artifact?.sourceRevision !== project.revision
                    ? "预览待更新"
                    : "预览就绪"}
              </span>
            )}
            <button type="button" title={directory} onClick={() => setModal("location")}>
              <FolderOpen />
              {project.name}
            </button>
          </div>
        </main>
        <PaneResizer
          className="wk-assistant-resizer"
          label="调整 AI 助手宽度"
          paneRef={assistantRef}
          containerRef={editorRef}
          getBounds={assistantWidthBounds}
          defaultWidth={400}
          side="left"
          onResize={setAssistantWidth}
          onReset={() => setAssistantWidth(null)}
          onResizingChange={(active) => setResizing(active ? "assistant" : null)}
        />
        <aside className="wk-assistant" aria-label="AI 助手" ref={assistantRef}>
          <header>
            <h2>
              <Sparkles aria-hidden="true" />
              AI 助手
            </h2>
            <AssistantHistory
              assistant={assistant}
              sessionId={session?.identity.id}
              disabled={!session || aiBusy || !!pending}
              onChange={(options) =>
                void perform(options.fresh ? "正在新建会话…" : "正在打开会话…", async () => {
                  if (session?.getSnapshot().activeTaskId) throw new Error("请等待当前 AI 创作完成后再切换会话。");
                  await changeChat(options);
                })
              }
            />
          </header>
          {guarded ? (
            <AssistantChat
              key={guarded.identity.id}
              session={guarded}
              project={project}
              hasError={!!diagnostics.length || !!(runtimeError && artifact?.sourceRevision === project.revision)}
            />
          ) : sessionError ? (
            <div className="wk-empty">
              <ErrorNotice>{sessionError}</ErrorNotice>
              <button className="wk-button" onClick={retryChat}>
                重新连接助手
              </button>
            </div>
          ) : (
            <Busy text="正在连接 AI…" />
          )}
        </aside>
      </div>

      {modal === "location" && (
        <Modal title="项目位置" onClose={() => setModal(null)}>
          <div className="wk-modal-body">
            <p className="break-all select-text">{directory || "项目位置暂不可用"}</p>
          </div>
          <footer>
            <button className="wk-button" onClick={() => setModal(null)}>
              完成
            </button>
          </footer>
        </Modal>
      )}
      {modal === "images" && (
        <ProjectImagesDialog
          project={project}
          onClose={() => setModal(null)}
          onSaved={(images) => {
            update({ ...current.current.project, ...images });
            setModal(null);
            void perform("正在更新…", async () => {
              await refresh();
              await rebuildPreview();
            });
          }}
        />
      )}
      {review && (
        <Modal title="发布到本机" onClose={() => setReview(undefined)} busy={!!pending}>
          <div className="wk-modal-body">
            <strong>
              {review.name} · {review.id} · V{versionNumber}
            </strong>
            <PluginReviewSummary plugin={review} />
            <p>确认后将替换本项目上次发布的插件。</p>
          </div>
          <footer>
            <button className="wk-button" disabled={!!pending} onClick={() => setReview(undefined)}>
              取消
            </button>
            <button
              className="wk-button is-primary"
              disabled={!!pending}
              onClick={() =>
                void perform("正在发布…", async () => {
                  const plugin = await api.publish(project.id, review.review);
                  setReview(undefined);
                  await usePluginCatalogStore.getState().invalidate();
                  toast.success(plugin.enabled ? "已发布到本机。" : "已更新，插件仍处于停用状态。");
                })
              }
            >
              信任并发布
            </button>
          </footer>
        </Modal>
      )}
      {modal === "save" && (
        <Modal title={versionNumber ? "保存版本" : "保存到应用库"} onClose={() => setModal(null)} busy={!!pending}>
          <div className="wk-modal-body">
            <div className="flex min-w-0 items-center gap-3">
              <ProjectIcon project={project} className="size-11" />
              <div className="min-w-0">
                <strong className="block truncate">{project.name}</strong>
                <p>
                  {artifact?.manifest.publishable
                    ? "保存后需单独确认发布，后台模块和对外服务才会生效。"
                    : versionNumber
                      ? "更新当前运行版本，保留应用数据。"
                      : "保存后可以从应用库直接打开，仅在本机可用。"}
                </p>
              </div>
            </div>
            {!pinned && (
              <label className="wk-pin-option">
                <input
                  type="checkbox"
                  checked={pinOnSave}
                  onChange={(event) => setPinOnSave(event.target.checked)}
                  disabled={!!pending}
                />
                同时添加到首页
              </label>
            )}
          </div>
          <footer>
            <button className="wk-button" onClick={() => setModal(null)} disabled={!!pending}>
              取消
            </button>
            <button className="wk-button is-primary" disabled={!!pending} onClick={() => void saveVersion()}>
              {pending ? <LoaderCircle className="wk-spin" /> : null}保存
            </button>
          </footer>
        </Modal>
      )}
      {modal === "file" && (
        <Modal title="新建源码文件" onClose={() => setModal(null)} busy={!!pending}>
          <div className="wk-modal-body">
            <label htmlFor="wk-file-name">文件名</label>
            <input
              id="wk-file-name"
              value={newPath}
              onChange={(event) => setNewPath(event.target.value)}
              placeholder="例如 main/components/Counter.tsx"
              maxLength={128}
              autoFocus
            />
            <p>在 main/、plugin/ 或 test/ 下创建 JS、TS、CSS、JSON 或文本文件。</p>
          </div>
          <footer>
            <button className="wk-button" disabled={!!pending} onClick={() => setModal(null)}>
              取消
            </button>
            <button
              className="wk-button is-primary"
              disabled={!!pending || !newPath.trim()}
              onClick={() =>
                void perform("正在创建文件…", async () => {
                  await saveSource();
                  const latest = await api.project(project.id);
                  if (latest.files.includes(newPath.trim())) throw new Error("文件已存在。");
                  const next = await api.write(project.id, newPath.trim(), "", latest.revision);
                  update(next);
                  setPath(newPath.trim());
                  setArtifact(null);
                  setModal(null);
                  toast.success("文件已创建。");
                })
              }
            >
              创建文件
            </button>
          </footer>
        </Modal>
      )}
      {modal === "versions" && (
        <VersionsDialog
          project={project}
          pending={pending}
          disabled={disabled}
          hasUnsavedChanges={hasUnsavedChanges}
          onClose={() => setModal(null)}
          onCreate={() => void saveVersion(true)}
          onRestore={(id) => void restoreVersion(id)}
        />
      )}
      {(modal === "reload" || modal === "delete") && (
        <Modal
          title={modal === "reload" ? "重新读取源码" : "删除源码文件"}
          onClose={() => setModal(null)}
          busy={!!pending}
        >
          <div className="wk-modal-body">
            <p>
              {modal === "reload"
                ? "重新读取会丢弃这个文件的本地未保存修改。"
                : `将删除 ${path}，保存的历史版本仍可恢复。`}
            </p>
          </div>
          <footer>
            <button className="wk-button" disabled={!!pending} onClick={() => setModal(null)}>
              取消
            </button>
            <button
              className={`wk-button ${modal === "delete" ? "is-destructive" : "is-primary"}`}
              disabled={!!pending}
              onClick={() =>
                void perform("正在更新源码…", async () => {
                  if (modal === "reload") {
                    await loadFile(path, true);
                    update(await api.project(project.id));
                  } else {
                    if (!current.current.source) throw new Error("请等待源码读取完成。");
                    const next = await api.deleteFile(project.id, path, current.current.source.revision);
                    update(next);
                    setPath(next.files[0]);
                    setArtifact(null);
                  }
                  setModal(null);
                  toast.success(modal === "delete" ? "文件已删除。" : "源码已重新读取。");
                })
              }
            >
              确认{modal === "delete" ? "删除" : "重新读取"}
            </button>
          </footer>
        </Modal>
      )}
    </div>
  );
}

const ProjectEditor = ({ id }: { id: string }) => {
  const navigate = useNavigate();
  const [ready, setReady] = useState<{ initial: ProjectDetail; assistant: ProjectAssistant }>();
  const [error, setError] = useState("");
  const [session, setSession] = useState<ApplicationChatSession>();
  const [sessionError, setSessionError] = useState("");
  const [retry, setRetry] = useState(0);
  const home = () => navigate("/apps", { replace: true });
  useEffect(() => {
    let active = true;
    let assistant: ProjectAssistant | undefined;
    setError("");
    const catalog = useApplicationCatalogStore.getState();
    if (!catalog.projects.some((project) => project.id === id)) void catalog.loadProjects();
    void api
      .project(id)
      .then(async (initial) => {
        if (!active) return;
        assistant = createProjectAssistant(id);
        setReady({ initial, assistant });
        try {
          const session = await assistant.open(initial);
          if (active) setSession(session);
        } catch (err) {
          if (active) setSessionError(errorText(err));
        }
      })
      .catch((err) => {
        if (active) setError(errorText(err));
      });
    return () => {
      active = false;
      assistant?.dispose();
    };
  }, [id, retry]);
  const changeChat = async (options: DeveloperSessionOptions) => {
    if (!ready) return;
    setSessionError("");
    const project = await api.project(id);
    const session = await ready.assistant.open(project, options);
    setSession(session);
  };
  return (
    <section className="wk-shell">
      {error ? (
        <Empty
          title="无法打开项目"
          action={
            <div className="flex gap-2">
              <button className="wk-button" onClick={home}>
                返回应用
              </button>
              <button className="wk-button" onClick={() => setRetry((n) => n + 1)}>
                重试
              </button>
            </div>
          }
        >
          {error}
        </Empty>
      ) : ready ? (
        <Editor
          {...ready}
          session={session}
          sessionError={sessionError}
          home={home}
          changeChat={changeChat}
          retryChat={() => void changeChat({}).catch((err) => setSessionError(errorText(err)))}
        />
      ) : (
        <Busy text="正在打开项目…" />
      )}
    </section>
  );
};

export default function ApplicationEditorPage() {
  const { projectId = "" } = useParams();
  return <ProjectEditor key={projectId} id={projectId} />;
}
