import { writeClipboardText } from "@mewvis/app-sdk/browser";
import {
  getApplicationDataClient,
  type ApplicationWorkspace,
} from "@mewvis/app-sdk/data";
import { getApplicationFileClient } from "@mewvis/app-sdk/files";
import {
  ArrowRight,
  Blocks,
  Castle,
  Folder,
  FolderOpen,
  GitFork,
  Grid2X2,
  Plus,
  SquareDashed,
  X,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SceneEditor } from "./editor";
import {
  createProjectRepository,
  SCENE_FILENAME,
  type OpenProject,
} from "./repository";
import { templates } from "./templates";
import "./styles.css";

type Operation = "choosing" | "creating" | "opening";
type Repository = ReturnType<typeof createProjectRepository>;

const templateIcons: Readonly<Record<string, LucideIcon | undefined>> = {
  board: Grid2X2,
  "tower-defense": Castle,
  story: GitFork,
};
const templateChoices = [
  { id: "", label: "空白场景", icon: SquareDashed },
  ...templates.map(({ id, kind }) => ({
    id,
    label: kind,
    icon: templateIcons[id] ?? Blocks,
  })),
];

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function App() {
  const repository = useRef<Repository | null>(null);
  const createDialog = useRef<HTMLDialogElement>(null);
  const projectNameInput = useRef<HTMLInputElement>(null);
  const [project, setProject] = useState<OpenProject | null>(null);
  const [projects, setProjects] = useState<ApplicationWorkspace[]>([]);
  const [selectedId, setSelectedId] = useState<string>();
  const [list, setList] = useState<{ loading?: boolean; error?: string }>({
    loading: true,
  });
  const [operation, setOperation] = useState<Operation>();
  const [name, setName] = useState("");
  const [directory, setDirectory] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [failure, setFailure] = useState<{
    operation: Operation;
    message: string;
  }>();
  const [reload, setReload] = useState(0);
  const inEditor = project !== null;

  function projectRepository() {
    return (repository.current ??= createProjectRepository(
      getApplicationDataClient().workspaces,
      getApplicationFileClient(),
    ));
  }

  useEffect(() => {
    if (inEditor) return;
    let current = true;
    setList({ loading: true });
    Promise.resolve()
      .then(() => projectRepository().list())
      .then(
        (entries) => {
          if (!current) return;
          setProjects(entries);
          setList({});
        },
        (error: unknown) => {
          if (current) setList({ error: errorText(error) });
        },
      );
    return () => {
      current = false;
    };
  }, [inEditor, reload]);

  async function run(next: Operation, task: () => Promise<void>) {
    setOperation(next);
    setFailure(undefined);
    try {
      await task();
    } catch (error) {
      setFailure({ operation: next, message: errorText(error) });
    } finally {
      setOperation(undefined);
    }
  }

  const selected = projects.find(({ id }) => id === selectedId) ?? projects[0];
  const canCreate = !operation && !!name.trim() && !!directory;
  const scenePath =
    directory && name.trim()
      ? directory.replace(/[\\/]+$/, "") +
        "/" +
        name.trim() +
        "/" +
        SCENE_FILENAME
      : "";

  function showCreateDialog() {
    setName("");
    setDirectory("");
    setTemplateId("");
    setFailure(undefined);
    createDialog.current?.showModal();
    projectNameInput.current?.focus();
  }

  function createProject() {
    if (!canCreate) return;
    void run("creating", async () => {
      const next = await projectRepository().create({
        name,
        directory,
        templateId,
      });
      if (!next) return;
      createDialog.current?.close();
      setSelectedId(next.workspace.id);
      setProject(next);
    });
  }

  if (project) {
    return (
      <SceneEditor
        key={project.workspace.id}
        editorId={project.file.editorId}
        initialScene={project.file.scene}
        copyText={writeClipboardText}
        onSave={async (file) => {
          const modifiedAt = await projectRepository().save(project, file);
          setProject({ ...project, modifiedAt });
        }}
        close={() => setProject(null)}
      />
    );
  }

  return (
    <div className="project-home">
      <header className="project-home-brand">
        <span className="project-brand-icon">
          <Blocks size={16} aria-hidden="true" />
        </span>
        <span>游戏沙盘</span>
      </header>
      <main className="project-home-layout">
        <section className="project-rail" aria-labelledby="project-list-title">
          <div className="project-list-heading">
            <h1 id="project-list-title">项目库</h1>
            <button
              type="button"
              className="project-button project-secondary"
              disabled={!!operation}
              onClick={showCreateDialog}
            >
              <Plus size={14} aria-hidden="true" />
              新建项目
            </button>
          </div>
          {list.loading ? (
            <p className="project-status" role="status">
              正在读取项目…
            </p>
          ) : list.error ? (
            <div className="project-status">
              <p className="project-error" role="alert">
                {list.error}
              </p>
              <button
                type="button"
                className="project-button project-secondary project-retry"
                onClick={() => setReload((value) => value + 1)}
              >
                重试
              </button>
            </div>
          ) : (
            <ul className="project-list" aria-label="项目">
              {projects.map(({ id, name }) => (
                <li key={id}>
                  <button
                    type="button"
                    className="project-row"
                    aria-pressed={selected?.id === id}
                    disabled={!!operation}
                    onClick={() => {
                      setSelectedId(id);
                      setFailure(undefined);
                    }}
                  >
                    <Folder size={16} aria-hidden="true" />
                    <span>{name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {!list.loading &&
          !list.error &&
          (selected ? (
            <section
              className="project-summary"
              aria-labelledby="selected-project-title"
              aria-busy={operation === "opening"}
            >
              <div aria-live="polite">
                <header className="project-summary-title">
                  <span className="project-folder-icon">
                    <FolderOpen size={21} aria-hidden="true" />
                  </span>
                  <h2 id="selected-project-title">{selected.name}</h2>
                </header>
                <dl className="project-information">
                  <div>
                    <dt>项目目录</dt>
                    <dd className="project-path">{selected.path}</dd>
                  </div>
                  <div>
                    <dt>场景文件</dt>
                    <dd className="project-path">{SCENE_FILENAME}</dd>
                  </div>
                </dl>
              </div>
              <button
                type="button"
                className="project-button project-primary"
                disabled={!!operation}
                onClick={() =>
                  void run("opening", async () => {
                    setProject(await projectRepository().open(selected.id));
                  })
                }
              >
                {operation === "opening" ? "正在打开…" : "打开项目"}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
              {failure?.operation === "opening" && (
                <p className="project-error" role="alert">
                  {failure.message}
                </p>
              )}
            </section>
          ) : (
            <div className="project-summary project-empty">
              <FolderOpen size={26} aria-hidden="true" />
              <p>暂无项目</p>
            </div>
          ))}
      </main>

      <dialog
        ref={createDialog}
        className="project-dialog"
        aria-labelledby="create-project-title"
        onCancel={(event) => {
          if (operation) event.preventDefault();
        }}
      >
        <header className="project-dialog-heading">
          <h2 id="create-project-title">新建项目</h2>
          <button
            type="button"
            className="project-button project-close"
            aria-label="关闭"
            disabled={!!operation}
            onClick={() => createDialog.current?.close()}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </header>
        <div className="project-dialog-content" aria-busy={!!operation}>
          <label className="project-field">
            <span>项目名称</span>
            <input
              ref={projectNameInput}
              type="text"
              maxLength={60}
              value={name}
              placeholder="例如：河岸棋盘"
              disabled={!!operation}
              onChange={(event) => setName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing)
                  createProject();
              }}
            />
          </label>
          <div className="project-field">
            <span id="project-directory-label">存放目录</span>
            <div
              className="project-directory"
              role="group"
              aria-labelledby="project-directory-label"
            >
              <div
                className="project-directory-value"
                title={directory || undefined}
              >
                <Folder size={16} aria-hidden="true" />
                <span>{directory || "请选择存放目录"}</span>
              </div>
              <button
                type="button"
                className="project-button project-secondary"
                disabled={!!operation}
                onClick={() =>
                  void run("choosing", async () => {
                    const chosen = await projectRepository().selectDirectory();
                    if (chosen) setDirectory(chosen);
                  })
                }
              >
                {operation === "choosing" ? "正在选择…" : "选择目录"}
              </button>
            </div>
          </div>
          <fieldset className="project-templates" disabled={!!operation}>
            <legend>场景模板</legend>
            <div className="project-template-choices">
              {templateChoices.map(({ id, label, icon: Icon }) => (
                <label key={id} className="project-template">
                  <input
                    type="radio"
                    name="project-template"
                    value={id}
                    checked={templateId === id}
                    onChange={() => setTemplateId(id)}
                  />
                  <Icon size={16} aria-hidden="true" />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </fieldset>
          {scenePath && <output className="project-path">{scenePath}</output>}
          {failure && failure.operation !== "opening" && (
            <p className="project-error" role="alert">
              {failure.message}
            </p>
          )}
        </div>
        <footer className="project-dialog-actions">
          <button
            type="button"
            className="project-button project-secondary"
            disabled={!!operation}
            onClick={() => createDialog.current?.close()}
          >
            取消
          </button>
          <button
            type="button"
            className="project-button project-primary"
            disabled={!canCreate}
            onClick={createProject}
          >
            {operation === "creating" ? "正在创建…" : "创建项目"}
          </button>
        </footer>
      </dialog>
    </div>
  );
}
