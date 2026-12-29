import {
  BookOpen,
  ArrowLeft,
  PencilLine,
  Workflow,
  ShieldCheck,
  Images,
  FileJson,
  FilePlus2,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
  X,
  ChevronDown,
} from "lucide-react";
import type { EditHost } from "../../renderer/contracts";
import { ProjectPoster } from "../projects/Poster";
import type { TestRun } from "../play/retest";
import type { SessionView } from "./edit-session";

type Props = {
  view: SessionView;
  host: EditHost;
  live: boolean;
  test?: TestRun;
  begin: (dialog: "switch" | "scenes" | "files" | "issues" | "json") => void;
  openLibrary: () => void;
  undo: () => void;
  redo: () => void;
  save: () => void;
  close: () => void;
  simulate?: () => void;
  toggleLive: () => void;
  launch: (action: "resume" | "replay" | "play") => void;
  restore: () => void;
  adopt: () => void;
};
export function WorkbenchToolbar({
  view,
  host,
  live,
  test,
  begin,
  openLibrary,
  undo,
  redo,
  save,
  close,
  simulate,
  toggleLive,
  launch,
  restore,
  adopt,
}: Props) {
  const { current, sceneId, target, dirty, mode } = view;
  const { name: title, game } = current;
  return (
    <>
      <header className="gs-bar gs-edit-header">
        <button
          className="gs-brand"
          title="切换项目与项目设置"
          aria-label={"切换项目 · " + title}
          disabled={view.saving}
          onClick={() => begin("switch")}
        >
          <ProjectPoster content={current} />
          <span className="gs-work-title">
            <strong>{title}</strong>
            <small className="gs-save-state">
              {view.readOnly
                ? "只读"
                : view.saving
                  ? "保存中…"
                  : dirty
                    ? "未保存"
                    : view.binding
                      ? "已保存"
                      : "编辑副本"}
            </small>
          </span>
          <ChevronDown />
        </button>
        <div className="gs-switch" role="group" aria-label="编辑方式">
          <button
            aria-pressed={mode === "simple"}
            onClick={() => host.reveal("simple", target)}
          >
            <PencilLine />
            简单编辑
          </button>
          <button
            aria-pressed={mode === "advanced"}
            onClick={() => host.reveal("advanced", target)}
          >
            <Workflow />
            高级编辑
          </button>
        </div>
        <div className="gs-actions">
          {mode === "advanced" && (
            <button
              disabled={view.readOnly}
              title="规则库"
              aria-label="规则库"
              onClick={openLibrary}
            >
              <BookOpen />
              <span>规则库</span>
            </button>
          )}
          <button
            disabled={!view.past}
            onClick={undo}
            title="撤销"
            aria-label="撤销"
          >
            <Undo2 />
          </button>
          <button
            disabled={!view.future}
            onClick={redo}
            title="重做"
            aria-label="重做"
          >
            <Redo2 />
          </button>
          <button
            disabled={!view.canSave || view.saving}
            onClick={save}
            aria-label="保存项目"
          >
            <Save />
            <span>保存</span>
          </button>
          <button
            className={live ? "gs-leave-live" : "gs-primary"}
            disabled={!live && !view.canPlay}
            aria-label={live ? "回到场景" : "实时试玩"}
            onClick={toggleLive}
          >
            {live ? (
              <>
                <ArrowLeft />
                回到场景
              </>
            ) : (
              <>
                <Play fill="currentColor" />
                实时试玩
              </>
            )}
          </button>
          <button onClick={close} className="gs-icon" aria-label="关闭项目">
            <X />
          </button>
        </div>
      </header>
      <div className="gs-subbar gs-edit-tools">
        <select
          aria-label="当前编辑场景"
          value={sceneId}
          onChange={(e) => host.focus({ kind: "scene", id: e.target.value })}
        >
          {game.scenes.map((s) => (
            <option value={s.id} key={s.id}>
              {s.id === game.entrySceneId ? "入口 · " : ""}
              {s.name}
            </option>
          ))}
        </select>
        <button
          title="管理场景"
          aria-label="管理场景"
          onClick={() => begin("scenes")}
        >
          <FilePlus2 />
          <span>管理场景</span>
        </button>
        <button
          aria-label="项目资源"
          title="项目资源"
          onClick={() => begin("files")}
        >
          <Images />
          <span>资源</span>
        </button>
        {mode === "advanced" && (
          <button
            aria-label="游戏文档 JSON"
            title="游戏文档 JSON"
            onClick={() => begin("json")}
          >
            <FileJson />
            <span>文档</span>
          </button>
        )}
        {simulate && (
          <button disabled={!view.canPlay} onClick={simulate}>
            操作试算
          </button>
        )}
        {!live && (
          <button disabled={!view.canPlay} onClick={() => launch("play")}>
            <Play />
            独立试玩
          </button>
        )}
        {test && (
          <>
            {!live && !test.session.current().result && (
              <button onClick={() => launch("resume")}>继续原局</button>
            )}
            {!live && (
              <button disabled={!view.canPlay} onClick={() => launch("replay")}>
                <RotateCcw />
                复测上局
              </button>
            )}
            {test.original && <button onClick={restore}>恢复基准局</button>}
            {test.comparison && !test.comparison.blocked && (
              <button onClick={adopt}>以本次为基准</button>
            )}
          </>
        )}
        <button
          className={view.canPlay ? "gs-check" : "gs-check gs-danger"}
          aria-label="项目检查"
          onClick={() => begin("issues")}
        >
          <ShieldCheck />
          检查
          {view.diagnostics.length ? " · " + view.diagnostics.length : ""}
        </button>
      </div>
    </>
  );
}
