import { useEffect, useState } from "react";
import {
  ArrowRight,
  Image,
  FolderOpen,
  Settings2,
  ShieldCheck,
} from "lucide-react";
import type { OpenedProject, ProjectListItem } from "../projects/project";
import type { Repository } from "../projects/repository";
import { ProjectPoster } from "../projects/Poster";
import { Dialog } from "../ui/Dialog";
import { message } from "../host/files";
import type { EditSession, SessionView } from "./edit-session";

export type ProjectChange = EditSession | OpenedProject;
export function ProjectSwitch({
  current,
  others,
  repository,
  close,
  action,
  switchTo,
}: {
  current: SessionView;
  others: EditSession[];
  repository: Repository;
  close: () => void;
  action: (option: "settings" | "cover" | "issues") => void;
  switchTo: (next: ProjectChange) => void;
}) {
  const [saved, list] = useState<ProjectListItem[]>();
  const [error, warn] = useState(""),
    [busy, wait] = useState(false);
  const [search, filter] = useState("");
  useEffect(() => {
    let active = true;
    void repository.list().then(
      (rows) => {
        if (active) list(rows);
      },
      (e) => {
        if (active) warn(message(e));
      },
    );
    return () => {
      active = false;
    };
  }, [repository]);
  const open = async (id: string) => {
    if (busy) return;
    wait(true);
    try {
      switchTo(await repository.open(id));
    } catch (e) {
      warn(message(e));
      wait(false);
    }
  };
  const ids = new Set(
    [current, ...others.map((s) => s.read())].map(
      (v) => v.binding?.workspace.id,
    ),
  );
  const disks = saved?.filter((p) => !ids.has(p.workspace.id)) ?? [];
  const matches = (name: string) =>
    name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase());
  return (
    <Dialog title="切换项目" busy={busy} close={close}>
      <div className="gs-picker-item gs-current-project">
        <ProjectPoster content={current.current} />
        <span>
          {current.current.name}
          <small>
            {current.dirty ? "未保存" : current.binding ? "已保存" : "编辑副本"}
          </small>
        </span>
      </div>
      <div className="gs-list-actions">
        <button disabled={busy} onClick={() => action("settings")}>
          <Settings2 />
          项目设置
        </button>
        <button
          disabled={current.readOnly || busy}
          onClick={() => action("cover")}
        >
          <Image />
          调整封面
        </button>
        <button disabled={busy} onClick={() => action("issues")}>
          <ShieldCheck />
          项目检查
        </button>
      </div>
      {error && <p role="alert">{error}</p>}
      {others.length + disks.length > 0 ? (
        <>
          <small>
            切换后本次编辑和试玩进度会保留，关闭当前项目后可回到上一份。
          </small>
          {others.length + disks.length > 5 && (
            <input
              type="search"
              placeholder="查找项目"
              aria-label="查找项目"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
          )}
          {others
            .filter((s) => matches(s.read().current.name))
            .map((s) => {
              const view = s.read();
              return (
                <button
                  key={view.stamp.sessionId}
                  className="gs-picker-item"
                  disabled={busy}
                  onClick={() => switchTo(s)}
                  aria-label={"切回" + view.current.name}
                >
                  <ProjectPoster content={view.current} />
                  <span>
                    {view.current.name}
                    <small>{view.dirty ? "未保存 · " : ""}继续上次编辑</small>
                  </span>
                  <ArrowRight />
                </button>
              );
            })}
          {disks
            .filter((p) => matches(p.title))
            .map((p) => (
              <button
                key={p.workspace.id}
                className="gs-picker-item"
                disabled={busy || !!p.issue}
                onClick={() => void open(p.workspace.id)}
                aria-label={"切换到" + p.title}
              >
                <FolderOpen />
                <span>
                  {p.title}
                  <small>{p.issue ?? p.workspace.path}</small>
                </span>
                <ArrowRight />
              </button>
            ))}
        </>
      ) : (
        <small>
          {saved ? "当前没有其他已登记的项目。" : "正在读取项目列表…"}
        </small>
      )}
    </Dialog>
  );
}
