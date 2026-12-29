import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  Blocks,
  Copy,
  Ellipsis,
  FolderOpen,
  Image,
  PencilLine,
  Play,
  RefreshCw,
  Search,
  Unlink,
} from "lucide-react";
import { byId } from "../../editor/protocol";
import { message } from "../host/files";
import type { ProjectListItem } from "./project";
import type { Repository } from "./repository";
import { FilmStrip, filmCount, firstFilm } from "./FilmStrip";
import { ProjectPoster } from "./Poster";

type Poster = Awaited<ReturnType<Repository["poster"]>>;
type Option =
  "rename" | "copy" | "cover" | "folder" | "detach" | "edit" | "play";
type Props = {
  projects: ProjectListItem[];
  repository: Repository;
  current?: string;
  busy: boolean;
  draftCount: number;
  openDrafts: () => void;
  refresh: () => void;
  explore: () => void;
  select: (id: string) => void;
  action: (item: ProjectListItem, op: Option) => void;
};
function updated(time?: number) {
  if (!time) return "已登记";
  const since = Date.now() - time;
  if (since < 60000) return "刚刚";
  if (since < 3600000) return Math.floor(since / 60000) + " 分钟前";
  if (since < 86400000) return Math.floor(since / 3600000) + " 小时前";
  return new Date(time).toLocaleDateString();
}
function More({
  row,
  busy,
  choose,
}: {
  row: ProjectListItem;
  busy: boolean;
  choose: (op: Option) => void;
}) {
  const [open, set] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null),
    wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) set(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const act = (op: Option) => {
    set(false);
    toggle.current?.focus();
    choose(op);
  };
  return (
    <div
      ref={wrap}
      className="gs-overflow"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          set(false);
          toggle.current?.focus();
        }
      }}
      onBlur={(e) => {
        if (!wrap.current?.contains(e.relatedTarget as Node | null)) set(false);
      }}
    >
      <button
        ref={toggle}
        aria-label={row.title + "更多操作"}
        aria-expanded={open}
        disabled={busy}
        onClick={() => set(!open)}
      >
        <Ellipsis />
      </button>
      {open && (
        <div role="group" className="gs-options" aria-label="项目操作">
          <button onClick={() => act("rename")} disabled={!!row.issue}>
            <PencilLine />
            重命名
          </button>
          <button onClick={() => act("copy")} disabled={!!row.issue}>
            <Copy />
            创建副本
          </button>
          <button onClick={() => act("folder")}>
            <FolderOpen />
            查看项目位置
          </button>
          <button className="gs-danger" onClick={() => act("detach")}>
            <Unlink />
            移出项目库
          </button>
        </div>
      )}
    </div>
  );
}

export function ProjectExhibit({
  projects,
  repository,
  current,
  select,
  busy,
  draftCount,
  openDrafts,
  explore,
  refresh,
  action,
}: Props) {
  const [filter, search] = useState(""),
    [sort, order] = useState("recent");
  const [images, store] = useState<Map<string, Poster | string>>(new Map());
  const list = useMemo(() => {
    const term = filter.trim().toLocaleLowerCase();
    const next = projects.filter((p) =>
      p.title.toLocaleLowerCase().includes(term),
    );
    if (sort === "name")
      next.sort((a, b) => a.title.localeCompare(b.title, "zh-CN"));
    return next;
  }, [filter, projects, sort]);
  const row = list.find((p) => p.workspace.id === current) ?? list[0];
  const from = firstFilm(list.length, list.indexOf(row));
  useEffect(() => {
    let disposed = false;
    const ids = list
      .slice(from, from + filmCount)
      .filter((p) => !p.issue)
      .map((p) => p.workspace.id);
    // Only the three visible covers are read. Unmounted entries release their URLs.
    store(new Map());
    for (const id of ids) {
      const add = (result: Poster | string) => {
        if (!disposed) store((prev) => new Map(prev).set(id, result));
      };
      void repository.poster(id).then(add, (e) => add(message(e)));
    }
    return () => {
      disposed = true;
    };
  }, [repository, list, from]);
  function poster(p: ProjectListItem) {
    const value = images.get(p.workspace.id);
    if (!value || typeof value === "string")
      return (
        <span className="gs-poster gs-poster-fallback">
          <Blocks />
        </span>
      );
    return <ProjectPoster content={value} />;
  }
  const data = row && images.get(row.workspace.id);
  const info = typeof data === "object" ? data : undefined;
  const scene = info && byId(info.game.scenes, info.game.entrySceneId);
  const issue = row?.issue ?? (typeof data === "string" ? data : undefined);
  const facts = scene?.parameters
    .slice(0, 2)
    .map((p) => p.label + " " + String(p.value))
    .join("　·　");
  return (
    <section className="gs-showcase gs-exhibit">
      <div className="gs-between gs-list-tools">
        <div className="gs-actions">
          <h1>我的项目</h1>
          <button disabled={busy} onClick={openDrafts} aria-label="草稿箱">
            <Archive />
            草稿箱{draftCount > 0 && <b>{draftCount}</b>}
          </button>
          <button
            className="gs-icon"
            disabled={busy}
            onClick={refresh}
            aria-label="刷新列表"
          >
            <RefreshCw />
          </button>
        </div>
        {!!projects.length && (
          <div className="gs-actions">
            <div className="gs-find">
              <Search />
              <input
                type="search"
                placeholder="搜索项目"
                aria-label="搜索项目"
                value={filter}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select
              aria-label="项目排序"
              value={sort}
              onChange={(e) => order(e.target.value)}
            >
              <option value="recent">最近使用</option>
              <option value="name">项目名称</option>
            </select>
          </div>
        )}
      </div>
      {row ? (
        <>
          <article
            className="gs-banner gs-work-art"
            key={row.workspace.id}
            aria-label={row.title}
          >
            <button
              className="gs-banner-art"
              aria-label={"打开" + row.title}
              disabled={busy || !!issue}
              onClick={() => action(row, "edit")}
            >
              {poster(row)}
            </button>
            <div className="gs-banner-copy">
              <span className="gs-kicker">
                {scene?.name ?? "本地项目"} · {updated(row.lastUsed)}
              </span>
              <h2
                className={row.title.length > 9 ? "gs-long-title" : ""}
                title={row.title}
              >
                {row.title}
              </h2>
              <p>
                {issue ??
                  (facts ||
                    (info
                      ? info.game.scenes.length + " 个场景 · " + info.game.title
                      : ""))}
              </p>
              <div className="gs-hero-actions">
                <button
                  disabled={busy || !!issue}
                  className="gs-primary"
                  onClick={() => action(row, "edit")}
                >
                  <PencilLine />
                  继续编辑
                </button>
                <button
                  disabled={busy || !!issue}
                  onClick={() => action(row, "play")}
                >
                  <Play />
                  试玩
                </button>
              </div>
            </div>
            <button
              className="gs-camera"
              disabled={busy || !!issue}
              onClick={() => action(row, "cover")}
            >
              <Image />
              调整封面
            </button>
            <More row={row} busy={busy} choose={(op) => action(row, op)} />
          </article>
          {list.length > 1 && (
            <FilmStrip
              label="切换作品"
              current={row.workspace.id}
              disabled={busy}
              select={select}
              items={list.map((p) => ({
                id: p.workspace.id,
                title: p.title,
                subtitle: p.issue ?? updated(p.lastUsed),
                poster: poster(p),
              }))}
            />
          )}
        </>
      ) : (
        <div className="gs-library-empty">
          <Blocks />
          <h2>{projects.length ? "没有匹配的项目" : "还没有项目"}</h2>
          <p>
            {projects.length
              ? "换个名称试试。"
              : "从模板开始，或打开本地作品。"}
          </p>
          <button
            className="gs-primary"
            onClick={projects.length ? () => search("") : explore}
          >
            {projects.length ? "清除搜索" : "探索游戏"}
          </button>
        </div>
      )}
    </section>
  );
}
