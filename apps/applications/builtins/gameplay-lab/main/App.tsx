import { writeClipboardText } from "@mewvis/app-sdk/browser";
import {
  getApplicationDataClient,
  type ApplicationWorkspace,
} from "@mewvis/app-sdk/data";
import { getApplicationFileClient } from "@mewvis/app-sdk/files";
import { ArrowUpRight, Folder, FolderOpen, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import appIcon from "../assets/icon-sandbox.png";
import { SceneEditor } from "./editor";
import { createProjectRepository, type OpenProject } from "./repository";
import { templates } from "./templates";
import "./styles.css";

type Operation = "choosing" | "creating" | "opening";
type Repository = ReturnType<typeof createProjectRepository>;

function errorText(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export default function App() {
  const repository = useRef<Repository | null>(null);
  const [project, setProject] = useState<OpenProject | null>(null);
  const [projects, setProjects] = useState<ApplicationWorkspace[]>([]);
  const [list, setList] = useState<{ loading?: boolean; error?: string }>({
    loading: true,
  });
  const [operation, setOperation] = useState<Operation>();
  const [name, setName] = useState("");
  const [directory, setDirectory] = useState("");
  const [templateId, setTemplateId] = useState("");
  const [error, setError] = useState("");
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
    setError("");
    try {
      await task();
    } catch (error) {
      setError(errorText(error));
    } finally {
      setOperation(undefined);
    }
  }

  const canCreate = !operation && !!name.trim() && !!directory;

  function createProject() {
    if (!canCreate) return;
    void run("creating", async () => {
      const next = await projectRepository().create({
        name,
        directory,
        templateId,
      });
      if (!next) return;
      setName("");
      setTemplateId("");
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
        <img src={appIcon} width={36} height={36} alt="" />
        <h1>游戏沙盘</h1>
      </header>
      <main className="project-home-layout" aria-busy={!!operation}>
        <section
          className="project-card"
          aria-labelledby="create-project-title"
        >
          <h2 id="create-project-title">创建项目</h2>
          <div className="project-field">
            <label htmlFor="project-name">项目名称</label>
            <input
              id="project-name"
              maxLength={60}
              value={name}
              placeholder="为游戏起个名字"
              disabled={!!operation}
              onChange={(event) => setName(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing)
                  createProject();
              }}
            />
          </div>
          <div className="project-field">
            <span id="project-directory-label">存放目录</span>
            <button
              type="button"
              className="project-directory"
              aria-label="选择存放目录"
              aria-describedby="project-directory-help"
              disabled={!!operation}
              onClick={() =>
                void run("choosing", async () => {
                  const selected = await projectRepository().selectDirectory();
                  if (selected) setDirectory(selected);
                })
              }
            >
              <FolderOpen size={18} aria-hidden="true" />
              <span title={directory}>
                {operation === "choosing"
                  ? "正在选择…"
                  : directory || "选择文件夹"}
              </span>
            </button>
            <p id="project-directory-help">
              将在所选目录下创建一个以项目名称命名的文件夹。
            </p>
          </div>
          <div className="project-field">
            <label htmlFor="project-template">场景模板</label>
            <select
              id="project-template"
              value={templateId}
              disabled={!!operation}
              onChange={(event) => setTemplateId(event.currentTarget.value)}
            >
              <option value="">空白场景</option>
              {templates.map(({ id, kind, label }) => (
                <option key={id} value={id}>
                  {kind} · {label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className="project-primary"
            disabled={!canCreate}
            onClick={createProject}
          >
            <Plus size={18} aria-hidden="true" />
            {operation === "creating" ? "正在创建…" : "创建项目"}
          </button>
          {error && (
            <p className="project-error" role="alert">
              {error}
            </p>
          )}
        </section>

        <section className="project-card" aria-labelledby="open-project-title">
          <h2 id="open-project-title">打开项目</h2>
          {list.loading ? (
            <p className="project-empty" role="status">
              正在读取项目…
            </p>
          ) : list.error ? (
            <div className="project-empty">
              <p className="project-error" role="alert">
                {list.error}
              </p>
              <button
                type="button"
                className="project-retry"
                onClick={() => setReload((value) => value + 1)}
              >
                重试
              </button>
            </div>
          ) : projects.length ? (
            <ul className="project-list">
              {projects.map(({ id, name, path }) => (
                <li key={id}>
                  <button
                    type="button"
                    className="project-row"
                    aria-label={`打开项目 ${name}`}
                    disabled={!!operation}
                    onClick={() =>
                      void run("opening", async () => {
                        setProject(await projectRepository().open(id));
                      })
                    }
                  >
                    <Folder size={18} aria-hidden="true" />
                    <span>
                      <strong>{name}</strong>
                      <small title={path}>{path}</small>
                    </span>
                    <ArrowUpRight size={17} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="project-empty">暂无项目</p>
          )}
          {operation === "opening" && (
            <p className="project-empty" role="status">
              正在打开项目…
            </p>
          )}
        </section>
      </main>
    </div>
  );
}
