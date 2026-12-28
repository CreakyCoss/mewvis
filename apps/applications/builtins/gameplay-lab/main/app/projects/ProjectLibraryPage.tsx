import { useEffect, useState, useRef } from "react";
import {
  Blocks,
  Plus,
  FolderOpen,
  Folder,
  Unlink,
  History,
  RefreshCw,
} from "lucide-react";
import type {
  Content,
  OpenedProject,
  ProjectListItem,
  DraftInfo,
  DraftLibrary,
} from "./project";
import type { Repository } from "./repository";
import type { Creation } from "./creation";
import { message } from "../host/files";
import { TemplateGallery } from "./TemplateGallery";
import { Dialog } from "./Dialog";
import { CreateProjectDialog } from "./CreateProjectDialog";

type Props = {
  repository: Repository;
  creation: Creation;
  recovery: DraftLibrary;
  start: (
    c: Content,
    options: {
      play?: boolean;
      opened?: OpenedProject;
      recovered?: string;
      readOnly?: boolean;
    },
  ) => void;
};
export function ProjectLibraryPage({
  repository,
  creation,
  recovery,
  start,
}: Props) {
  const [projects, setProjects] = useState<ProjectListItem[]>([]),
    [drafts, setDrafts] = useState<DraftInfo[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [version, reload] = useState(0);
  const [dialog, show] = useState<
    "new" | "register" | { project: ProjectListItem } | { draft: DraftInfo }
  >();
  const draft = useRef<{
    key: string;
    content: Content;
    ticket?: Awaited<ReturnType<Repository["reserve"]>>;
  }>(undefined);
  useEffect(() => {
    let active = true;
    void repository
      .list()
      .then((list) => {
        if (active) setProjects(list);
      })
      .catch((e) => {
        if (active) setError(message(e));
      });
    void recovery
      .list()
      .then((items) => {
        if (active) setDrafts(items);
      })
      .catch((e) => {
        if (active) setError("无法读取恢复列表 · " + message(e));
      });
    return () => {
      active = false;
    };
  }, [repository, recovery, version]);
  async function act(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function open(id: string) {
    const p = await repository.open(id);
    start(p.content, { opened: p });
  }
  const items = creation.templates("game");
  return (
    <main className="gs-library">
      <header className="gs-bar">
        <span className="gs-brand">
          <Blocks />
          游戏沙盘
        </span>
        <div className="gs-actions">
          <button onClick={() => show("register")} disabled={busy}>
            <FolderOpen />
            打开目录
          </button>
          <button
            className="gs-primary"
            disabled={busy}
            onClick={() => show("new")}
          >
            <Plus />
            新建项目
          </button>
        </div>
      </header>
      <div className="gs-home-content">
        {error && (
          <p className="gs-message" role="alert">
            {error}
          </p>
        )}
        <TemplateGallery
          items={items}
          busy={busy}
          open={(templateId, play) =>
            void act(async () =>
              start(await creation.create({ templateId }), { play }),
            )
          }
        />
        {drafts.length > 0 && (
          <section>
            <h2>本地恢复</h2>
            {drafts.map((d) => (
              <div key={d.id} className="gs-project">
                <button
                  disabled={busy}
                  onClick={() =>
                    void act(async () => {
                      const saved = await recovery.read(d.id);
                      start(saved.content, {
                        recovered: d.id,
                        readOnly: saved.readOnly,
                      });
                    })
                  }
                >
                  <History />
                  {d.name}
                  <small>
                    {new Date(d.updatedAt).toLocaleString()} · 恢复为独立草稿
                  </small>
                </button>
                <button onClick={() => show({ draft: d })}>放弃副本</button>
              </div>
            ))}
          </section>
        )}
        <section>
          <div className="gs-between">
            <h2>项目库</h2>
            <button
              className="gs-icon"
              onClick={() => {
                setError("");
                reload((x) => x + 1);
              }}
              aria-label="刷新列表"
            >
              <RefreshCw />
            </button>
          </div>
          {projects.map((row) => (
            <div className="gs-project" key={row.workspace.id}>
              <button
                disabled={busy}
                onClick={() => void act(() => open(row.workspace.id))}
              >
                <Folder />
                {row.title}
                <small>{row.issue ?? row.workspace.path}</small>
              </button>
              {repository.reveal && (
                <button
                  className="gs-icon"
                  aria-label={"显示项目目录 " + row.title}
                  title="在文件管理器中显示"
                  onClick={() =>
                    void act(() => repository.reveal!(row.workspace.path))
                  }
                >
                  <FolderOpen />
                </button>
              )}
              <button
                className="gs-icon"
                aria-label={"移出项目库 " + row.title}
                title="移出项目库"
                onClick={() => show({ project: row })}
              >
                <Unlink />
              </button>
            </div>
          ))}
          {!projects.length && (
            <div className="gs-empty">
              <FolderOpen />
              已保存的项目会显示在这里。
            </div>
          )}
        </section>
      </div>
      {dialog === "new" && (
        <CreateProjectDialog
          title="新建项目"
          templates={items}
          repository={repository}
          close={() => {
            draft.current = undefined;
            show(undefined);
          }}
          submit={async (target, options) => {
            const key = JSON.stringify([target, options]);
            if (draft.current?.key !== key)
              draft.current = {
                key,
                content: await creation.create({
                  ...options,
                  name: target.name,
                }),
              };
            const saved = draft.current;
            saved.ticket ??= await repository.reserve(
              target.parent,
              target.folder,
            );
            if (!saved.ticket) return;
            const receipt = await repository.publish(
              saved.ticket,
              saved.content,
            );
            start(saved.content, {
              opened: {
                ...receipt,
                content: saved.content,
                diagnostics: [],
                readOnly: false,
              },
            });
          }}
        />
      )}
      {dialog === "register" && (
        <Dialog title="打开已有项目" busy={busy} close={() => show(undefined)}>
          <p>
            请选择包含 project.json
            的项目目录。宿主会登记该目录，可能创建工作区标记。游戏内容保持原样。
          </p>
          <footer>
            <button disabled={busy} onClick={() => show(undefined)}>
              取消
            </button>
            <button
              className="gs-primary"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  show(undefined);
                  const folder = await repository.selectDirectory();
                  if (folder) {
                    const ws = await repository.registerExisting(folder);
                    if (ws) await open(ws.id);
                  }
                })
              }
            >
              选择目录
            </button>
          </footer>
        </Dialog>
      )}
      {dialog && typeof dialog === "object" && (
        <Dialog
          title={"project" in dialog ? "移出项目库" : "放弃本地副本"}
          close={() => show(undefined)}
        >
          <p>
            {"project" in dialog
              ? "将解除「" +
                dialog.project.title +
                "」的登记，项目文件仍保留在原目录。"
              : "将删除「" +
                dialog.draft.name +
                "」的恢复副本，未保存的修改将无法找回。"}
          </p>
          <footer>
            <button onClick={() => show(undefined)}>取消</button>
            <button
              className="gs-danger"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  show(undefined);
                  if ("project" in dialog)
                    await repository.detach(dialog.project.workspace.id);
                  else await recovery.discard(dialog.draft.id);
                  reload((x) => x + 1);
                })
              }
            >
              确认
            </button>
          </footer>
        </Dialog>
      )}
    </main>
  );
}
