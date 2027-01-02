import { useEffect, useRef, useState } from "react";
import {
  Blocks,
  ChevronRight,
  FolderOpen,
  History,
  Plus,
  SquareDashed,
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
import { Dialog } from "../ui/Dialog";
import { TemplateGallery } from "./TemplateGallery";
import { TemplateDetails } from "./TemplateDetails";
import { opening, type Selection } from "./openings";
import { TemplatePoster } from "./Poster";
import { ProjectExhibit } from "./ProjectExhibit";
import { CoverDialog } from "./CoverDialog";
import { CreateProjectDialog } from "./CreateProjectDialog";
import "./gallery.css";

export type Launch = {
  play?: boolean;
  opened?: OpenedProject;
  recovered?: string;
  readOnly?: boolean;
  template?: { id: string; key: string; label: string; steps?: string[] };
};
type Props = {
  repository: Repository;
  creation: Creation;
  recovery: DraftLibrary;
  visible: boolean;
  previews: (NonNullable<Launch["template"]> & {
    content: Content;
    started: boolean;
  })[];
  returnToProject?: string;
  start: (content: Content, options: Launch) => void;
};
type Sheet =
  | "replace"
  | "new"
  | "create"
  | "register"
  | "drafts"
  | { project: ProjectListItem; task: "detach" | "folder" }
  | { draft: DraftInfo }
  | { opened: OpenedProject; task: "cover" | "copy" | "rename" };

function RenameProject({
  opened,
  repository,
  close,
  refresh,
}: {
  opened: OpenedProject;
  repository: Repository;
  close: () => void;
  refresh: () => void;
}) {
  const [name, change] = useState(opened.content.name),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function rename() {
    if (!name.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      if (name.trim() !== opened.content.name) {
        await repository.save(opened.workspace, opened.base, {
          ...opened.content,
          name: name.trim(),
        });
        refresh();
      }
      close();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  }
  return (
    <Dialog title="重命名" busy={busy} close={close}>
      <label className="gs-field">
        项目名称
        <input
          value={name}
          required
          maxLength={60}
          disabled={busy}
          onChange={(e) => change(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.nativeEvent.isComposing) void rename();
          }}
        />
      </label>
      <small>改名不会移动项目目录。</small>
      {error && <p role="alert">{error}</p>}
      <footer>
        <button onClick={close} disabled={busy}>
          取消
        </button>
        <button
          disabled={busy || !name.trim()}
          onClick={() => void rename()}
          className="gs-primary"
        >
          确认重命名
        </button>
      </footer>
    </Dialog>
  );
}
export function ProjectLibraryPage({
  repository,
  creation,
  recovery,
  start,
  visible,
  previews,
  returnToProject,
}: Props) {
  const [projects, setProjects] = useState<ProjectListItem[]>([]),
    [drafts, setDrafts] = useState<DraftInfo[]>([]);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [version, reload] = useState(0);
  const [dialog, show] = useState<Sheet>();
  const [tab, go] = useState<"explore" | "projects" | "detail">("explore");
  const [selected, select] = useState(""),
    [project, chooseProject] = useState("");
  const [choices, pick] = useState<Record<string, Selection>>({});
  const draft = useRef<{
    key: string;
    content: Content;
    ticket?: Awaited<ReturnType<Repository["reserve"]>>;
  }>(undefined);
  const items = creation.templates("game");
  const item = items.find((t) => t.id === selected) ?? items[0];
  const choice = (item && choices[item.id]) || { index: 0 };
  const refresh = () => {
    setError("");
    reload((v) => v + 1);
  };
  const dismiss = () => {
    draft.current = undefined;
    show(undefined);
  };
  useEffect(() => {
    if (!visible) return;
    let active = true;
    void repository.list().then(
      (list) => {
        if (active) setProjects(list);
      },
      (e) => {
        if (active) setError(message(e));
      },
    );
    void recovery.list().then(
      (list) => {
        if (active) setDrafts(list);
      },
      (e) => {
        if (active) setError("无法读取恢复列表 · " + message(e));
      },
    );
    return () => {
      active = false;
    };
  }, [visible, repository, recovery, version]);
  useEffect(() => {
    if (visible && returnToProject) {
      chooseProject(returnToProject);
      go("projects");
    }
  }, [visible, returnToProject]);
  async function act(fn: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  function begin(content: Content, options: Launch = {}) {
    dismiss();
    start(content, options);
  }
  const last = previews.find((p) => p.id === item?.id);
  function launch(play: boolean, replace = false) {
    const { inputs, key, label } = opening(item, choice);
    if (play && last?.started && last.key !== key && !replace) {
      show("replace");
      return;
    }
    void act(async () => {
      const content =
        last?.key === key
          ? last.content
          : await creation.create({ templateId: item.id, inputs });
      begin(content, {
        play,
        template: { id: item.id, key, label, steps: item.guide?.steps },
      });
    });
  }
  async function open(id: string, play = false) {
    const p = await repository.open(id);
    begin(p.content, { opened: p, play });
  }
  const create = dialog === "create";
  const copy =
    typeof dialog === "object" && "opened" in dialog && dialog.task === "copy"
      ? dialog.opened
      : undefined;
  if (!visible) return null;
  return (
    <main className="gs-library">
      <header className="gs-sandbox-header">
        <span className="gs-wordmark">
          <Blocks />
          游戏沙盘
        </span>
        <nav aria-label="首页导航">
          <button
            disabled={busy}
            aria-pressed={tab !== "projects"}
            onClick={() => go("explore")}
          >
            探索游戏
          </button>
          <button
            disabled={busy}
            aria-pressed={tab === "projects"}
            onClick={() => go("projects")}
          >
            我的项目
          </button>
        </nav>
        <div className="gs-actions">
          <button
            disabled={busy}
            aria-label="打开项目"
            onClick={() => show("register")}
          >
            <FolderOpen />
            <span>打开项目</span>
          </button>
          <button
            className="gs-primary"
            disabled={busy}
            onClick={() => show("new")}
          >
            <Plus />
            新建游戏
          </button>
        </div>
      </header>
      {error && (
        <div role="alert" className="gs-message">
          {error}
          <button onClick={() => setError("")}>关闭</button>
        </div>
      )}
      {tab === "projects" ? (
        <ProjectExhibit
          projects={projects}
          repository={repository}
          current={project}
          busy={busy}
          draftCount={drafts.length}
          openDrafts={() => show("drafts")}
          refresh={refresh}
          explore={() => go("explore")}
          select={chooseProject}
          action={(row, task) => {
            chooseProject(row.workspace.id);
            if (task === "folder" || task === "detach")
              show({ project: row, task });
            else if (task === "edit" || task === "play")
              void act(() => open(row.workspace.id, task === "play"));
            else
              void act(async () => {
                const opened = await repository.open(row.workspace.id);
                if (opened.readOnly)
                  throw Error("项目为只读，请在工作台查看项目检查。");
                show({ opened, task });
              });
          }}
        />
      ) : !item ? (
        <div className="gs-library-empty">
          <p>当前没有可用模板。</p>
          <button onClick={() => show("new")}>从空白开始</button>
        </div>
      ) : tab === "detail" ? (
        <TemplateDetails
          key={item.id}
          item={item}
          choice={choice}
          update={(v) => pick({ ...choices, [item.id]: v })}
          busy={busy}
          creation={creation}
          back={() => go("explore")}
          launch={launch}
          resumeKey={last?.key}
        />
      ) : (
        <TemplateGallery
          items={items}
          item={item}
          select={select}
          choices={choices}
          busy={busy}
          launch={launch}
          detail={() => go("detail")}
          resumeKeys={previews.map((p) => p.key)}
        />
      )}
      {dialog === "replace" && last && (
        <Dialog title="换个开局试玩？" busy={busy} close={dismiss}>
          <p>
            开始新一局后，「{last.label}
            」的试玩进度和操作记录会清空。已保存的项目不受影响。
          </p>
          <footer>
            <button disabled={busy} onClick={dismiss}>
              保留原局
            </button>
            <button
              disabled={busy}
              className="gs-primary"
              onClick={() => {
                dismiss();
                launch(true, true);
              }}
            >
              开始新一局
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === "new" && (
        <Dialog title="新建游戏" close={dismiss} busy={busy}>
          <button
            className="gs-picker-item"
            disabled={busy}
            onClick={() => void act(async () => begin(await creation.create()))}
          >
            <SquareDashed />
            <span>
              从空白开始<small>直接打开高级编辑，首次保存时选择目录</small>
            </span>
            <ChevronRight />
          </button>
          {items.map((t) => (
            <button
              key={t.id}
              className="gs-picker-item"
              disabled={busy}
              onClick={() => {
                dismiss();
                select(t.id);
                go("detail");
              }}
            >
              <TemplatePoster item={t} />
              <span>
                {t.title}
                <small>{t.tags.join(" · ")}</small>
              </span>
              <ChevronRight />
            </button>
          ))}
          <footer>
            <button onClick={() => show("create")} disabled={busy}>
              <FolderOpen />
              新建本地项目
            </button>
          </footer>
        </Dialog>
      )}
      {(create || copy) && (
        <CreateProjectDialog
          title={create ? "新建本地项目" : "创建副本"}
          templates={create ? items : undefined}
          initialName={copy ? copy.content.name + " 副本" : undefined}
          repository={repository}
          close={dismiss}
          submit={async (target, options) => {
            const key = JSON.stringify([target, options, copy?.workspace.id]);
            if (draft.current?.key !== key)
              draft.current = {
                key,
                content: copy
                  ? { ...copy.content, name: target.name }
                  : await creation.create({ ...options, name: target.name }),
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
            begin(saved.content, {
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
        <Dialog title="打开已有项目" busy={busy} close={dismiss}>
          <p>
            选择包含 project.json
            的项目目录。宿主会登记该目录，可能创建工作区标记。游戏内容保持原样。
          </p>
          <footer>
            <button disabled={busy} onClick={dismiss}>
              取消
            </button>
            <button
              className="gs-primary"
              disabled={busy}
              onClick={() =>
                void act(async () => {
                  dismiss();
                  const folder = await repository.selectDirectory();
                  if (!folder) return;
                  const ws = await repository.registerExisting(folder);
                  if (ws) {
                    refresh();
                    await open(ws.id);
                  }
                })
              }
            >
              选择目录
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === "drafts" && (
        <Dialog title="草稿箱" close={dismiss} busy={busy}>
          {drafts.length === 0 ? (
            <p>开启本地恢复后，未保存的编辑会出现在这里。</p>
          ) : (
            <small>恢复为独立草稿，原项目保持不变。</small>
          )}
          {drafts.map((d) => (
            <div key={d.id} className="gs-between">
              <button
                className="gs-picker-item"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    dismiss();
                    const saved = await recovery.read(d.id);
                    begin(saved.content, {
                      recovered: d.id,
                      readOnly: saved.readOnly,
                    });
                  })
                }
              >
                <History />
                <span>
                  {d.name}
                  <small>
                    {new Date(d.updatedAt).toLocaleString()} · 恢复草稿
                  </small>
                </span>
              </button>
              <button
                className="gs-danger"
                disabled={busy}
                onClick={() => show({ draft: d })}
              >
                放弃副本
              </button>
            </div>
          ))}
        </Dialog>
      )}
      {typeof dialog === "object" &&
        "opened" in dialog &&
        dialog.task === "cover" && (
          <CoverDialog
            content={dialog.opened.content}
            close={dismiss}
            apply={async (cover) => {
              const p = dialog.opened;
              await repository.save(p.workspace, p.base, {
                ...p.content,
                cover,
              });
              refresh();
            }}
          />
        )}
      {typeof dialog === "object" &&
        "opened" in dialog &&
        dialog.task === "rename" && (
          <RenameProject
            opened={dialog.opened}
            repository={repository}
            close={dismiss}
            refresh={refresh}
          />
        )}
      {typeof dialog === "object" &&
        "project" in dialog &&
        dialog.task === "folder" && (
          <Dialog title="项目位置" close={dismiss}>
            <p>{dialog.project.workspace.path}</p>
            <footer>
              {repository.reveal && (
                <button
                  onClick={() =>
                    void act(async () => {
                      dismiss();
                      await repository.reveal!(dialog.project.workspace.path);
                    })
                  }
                >
                  在文件管理器中显示
                </button>
              )}
              <button onClick={dismiss}>完成</button>
            </footer>
          </Dialog>
        )}
      {typeof dialog === "object" &&
        ("draft" in dialog ||
          ("project" in dialog && dialog.task === "detach")) && (
          <Dialog
            title={"project" in dialog ? "移出项目库" : "放弃本地副本"}
            close={dismiss}
            busy={busy}
          >
            <p>
              {"project" in dialog
                ? "将解除「" +
                  dialog.project.title +
                  "」的登记，文件仍保留在原目录。"
                : "将删除「" +
                  dialog.draft.name +
                  "」的恢复副本，未保存的修改将无法找回。"}
            </p>
            <footer>
              <button disabled={busy} onClick={dismiss}>
                取消
              </button>
              <button
                className="gs-danger"
                disabled={busy}
                onClick={() =>
                  void act(async () => {
                    dismiss();
                    if ("project" in dialog)
                      await repository.detach(dialog.project.workspace.id);
                    else await recovery.discard(dialog.draft.id);
                    refresh();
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
