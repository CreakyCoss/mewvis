import {
  useState,
  useMemo,
  useCallback,
  useRef,
  useSyncExternalStore,
  useEffect,
  type ComponentType,
} from "react";
import {
  Blocks,
  Images,
  FileJson,
  Copy,
  FilePlus2,
  Play,
  Redo2,
  RotateCcw,
  Save,
  Undo2,
  X,
  ChevronDown,
} from "lucide-react";
import { byId, type Editor } from "../../editor";
import type { Renderer, ActiveEditor } from "../../renderer";
import { assetReader } from "../projects/assets";
import type { Creation } from "../projects/creation";
import type { Repository } from "../projects/repository";
import {
  CreateProjectDialog,
  type SaveTarget,
} from "../projects/CreateProjectDialog";
import { Dialog } from "../projects/Dialog";
import { hasCode, message } from "../host/files";
import {
  createRunSession,
  samePlaySource,
  type RunSession,
} from "../play/run-session";
import { replay, type ReplayResult } from "../play/replay";
import type { PlayPageProps } from "../play/PlayPage";
import type { EditSession, SubmitResult } from "./edit-session";
import { ScenesDialog } from "./ScenesDialog";
import { DocumentDialog } from "./DocumentDialog";
import { ResourcesDialog } from "./ResourcesDialog";
import { TrialDialog } from "./TrialDialog";
import { ReviewDialog } from "./ReviewDialog";
import { createEditHost } from "./edit-host";
import type { RecoveryStore } from "./recovery";

type Props = {
  editor: Editor;
  renderer: Renderer;
  session: EditSession;
  PlayPage: ComponentType<PlayPageProps>;
  repository: Repository;
  creation: Creation;
  recovery: RecoveryStore;
  initialRun?: RunSession;
  recovered?: string;
  leave: () => void;
};
export function WorkbenchPage({
  PlayPage,
  editor,
  renderer,
  session,
  repository,
  creation,
  recovery,
  initialRun,
  recovered,
  leave,
}: Props) {
  const view = useSyncExternalStore(session.subscribe, session.read);
  const { current, sceneId, target, dirty, mode } = view;
  const { game } = current;
  const [error, setError] = useState(""),
    [dialog, show] = useState<
      "save" | "close" | "scenes" | "settings" | "issues" | "files" | "json"
    >();
  const [run, setRun] = useState<RunSession | undefined>(initialRun),
    [playing, setPlaying] = useState(!!initialRun);
  const [trial, startTrial] = useState<RunSession>();
  const [comparison, setComparison] = useState<ReplayResult>();
  const baseline = useRef<RunSession | undefined>(undefined);
  const active = useRef<ActiveEditor | undefined>(undefined);
  const settingsName = useRef<HTMLInputElement>(null);
  const closeOnSave = useRef(false);
  function commitSettings() {
    const field = settingsName.current;
    if (field && !field.readOnly) {
      if (!field.reportValidity() || !field.value.trim()) return;
      session.rename(field.value.trim());
    }
    show(undefined);
  }
  const [saveIssue, setSaveIssue] = useState<{
    message: string;
    uncertain: boolean;
  }>();
  const [protect, setProtect] = useState(true);
  const activate = useCallback((api: ActiveEditor) => {
    active.current = api;
    return () => {
      if (active.current === api) active.current = undefined;
    };
  }, []);
  const finish = useCallback(() => {
    const result = active.current?.finishInput();
    if (result && result !== "settled") {
      setError(
        result === "pending"
          ? "请先完成输入。"
          : "请先修正高亮字段，或按 Esc 放弃该次输入。",
      );
      return false;
    }
    if (session.read().review) return false;
    session.endGroup();
    setError("");
    return true;
  }, [session]);
  const host = useMemo(
    () => createEditHost(editor, session, finish),
    [editor, session, finish],
  );
  const reader = useMemo(() => assetReader(run?.source.assets ?? []), [run]);
  useEffect(() => {
    let live = true;
    void recovery
      .enabled()
      .then((enabled) => {
        if (live) {
          setProtect(enabled);
          session.protection(enabled);
        }
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [session, recovery]);
  useEffect(() => {
    function hide() {
      if (!document.hidden) return;
      active.current?.finishInput();
      void session.flush();
    }
    function unload(e: BeforeUnloadEvent) {
      const pending = active.current?.finishInput();
      if (
        session.read().dirty ||
        session.read().saving ||
        (pending && pending !== "settled")
      ) {
        void session.flush();
        e.preventDefault();
        e.returnValue = true;
      }
    }
    window.addEventListener("beforeunload", unload);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", unload);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [session]);
  function report(r: SubmitResult) {
    if (r.status === "needsResolution" || r.status === "rejected")
      setError(r.diagnostics.map((x) => x.message).join(" · "));
    if (r.status === "stale") setError("编辑内容已有变化，请重新选择。");
    return r;
  }
  async function close(discard = false) {
    if (!discard && !finish()) return;
    if (session.read().saving) {
      setError("请等待正在保存的内容写入完成。");
      return;
    }
    if (!discard && session.read().dirty) {
      run?.pause();
      show("close");
      return;
    }
    await session.close(discard);
    if (recovered && discard)
      await recovery.discard(recovered).catch((e) => setError(message(e)));
    run?.dispose();
    baseline.current?.dispose();
    leave();
  }
  async function save(as?: SaveTarget) {
    if (!finish()) return;
    if (!session.read().binding && !as) {
      show("save");
      return;
    }
    try {
      const switching = !!(as && session.read().binding);
      const receipt = await session.save(as);
      if (!receipt) return;
      if (switching) {
        run?.dispose();
        baseline.current?.dispose();
        baseline.current = undefined;
        setRun(undefined);
        setComparison(undefined);
        setPlaying(false);
      }
      show(undefined);
      if (recovered)
        await recovery
          .discard(recovered)
          .catch((e) => setError("已保存，本地副本清理失败 · " + message(e)));
      const closing = closeOnSave.current;
      closeOnSave.current = false;
      if (closing && !session.read().dirty) await close();
    } catch (e) {
      if (as) throw e;
      closeOnSave.current = false;
      setSaveIssue({
        message: message(e),
        uncertain: hasCode(e, "OUTCOME_UNKNOWN"),
      });
    }
  }
  function launch(action: "play" | "resume" | "replay" | "restart") {
    if (!finish()) return;
    try {
      if (action === "resume" && run) run.pause(false);
      else if (action === "replay" && run) {
        const result = replay(
          editor,
          session.read().current,
          baseline.current ?? run,
        );
        baseline.current ??= run;
        if (baseline.current !== run) run.dispose();
        setComparison(result);
        setRun(result.session);
      } else {
        const source =
          action === "restart" && run ? run.source : session.read().current;
        const next = createRunSession(editor, source);
        run?.dispose();
        baseline.current?.dispose();
        baseline.current = undefined;
        setComparison(undefined);
        setRun(next);
      }
      setPlaying(true);
    } catch (e) {
      setError(message(e));
    }
  }
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        e.isComposing ||
        document.querySelector("dialog[open]") ||
        dialog ||
        view.review ||
        playing ||
        !(e.metaKey || e.ctrlKey)
      )
        return;
      const key = e.key.toLowerCase();
      if (key === "s") {
        e.preventDefault();
        if (e.shiftKey && finish()) show("save");
        else void save();
      }
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,select,textarea,[contenteditable]")
      )
        return;
      if (key === "z" || key === "y") {
        e.preventDefault();
        if (finish()) {
          if (e.shiftKey || key === "y") session.redo();
          else session.undo();
        }
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  });
  const Editing =
    mode === "simple" ? renderer.SimpleEditor : renderer.AdvancedEditor;

  const closeDialog = () => {
    closeOnSave.current = false;
    show(undefined);
  };
  const begin = (type: NonNullable<typeof dialog>) => {
    if (finish()) show(type);
  };
  const title = current.name;
  return (
    <>
      {playing && run ? (
        <PlayPage
          Player={renderer.Player}
          session={run}
          reader={reader}
          title={run.source.game.title}
          comparison={comparison}
          locate={(target) => {
            const owner = target.prototypeId
              ? byId(game.prototypes, target.prototypeId)
              : target.sceneId
                ? byId(game.scenes, target.sceneId)
                : game;
            if (!byId(owner?.rules ?? [], target.id)) {
              setError("当前版本已经移除此规则。");
              return;
            }
            run.pause();
            setPlaying(false);
            session.focus(target, "advanced");
          }}
          previousVersion={!samePlaySource(run.source, current)}
          back={() => {
            run.pause();
            setPlaying(false);
          }}
          restart={() => launch("restart")}
          close={() => void close()}
        />
      ) : (
        <main className="gs-workspace">
          <header className="gs-bar">
            <button
              className="gs-brand"
              title="项目设置"
              onClick={() => begin("settings")}
            >
              <Blocks />
              <span>{title}</span>
              <ChevronDown />
            </button>
            <span className="gs-save-state">
              {view.readOnly
                ? "只读"
                : view.saving
                  ? "保存中…"
                  : dirty
                    ? "未保存"
                    : view.binding
                      ? "已保存"
                      : "编辑副本"}
            </span>
            <div className="gs-actions">
              <button
                disabled={!view.past}
                onClick={() => {
                  if (finish()) session.undo();
                }}
                title="撤销"
                aria-label="撤销"
              >
                <Undo2 />
              </button>
              <button
                disabled={!view.future}
                onClick={() => {
                  if (finish()) session.redo();
                }}
                title="重做"
                aria-label="重做"
              >
                <Redo2 />
              </button>
              <button
                disabled={!view.canSave || view.saving}
                onClick={() => void save()}
                aria-label="保存项目"
              >
                <Save />
                <span>保存</span>
              </button>
              <button
                className="gs-primary"
                disabled={!view.canPlay}
                onClick={() => launch("play")}
              >
                <Play fill="currentColor" />
                试玩
              </button>
              <button
                onClick={() => void close()}
                className="gs-icon"
                aria-label="关闭项目"
              >
                <X />
              </button>
            </div>
          </header>
          <div className="gs-subbar">
            <div className="gs-switch">
              <button
                aria-pressed={mode === "simple"}
                onClick={() => host.reveal("simple", target)}
              >
                简易编辑
              </button>
              <button
                aria-pressed={mode === "advanced"}
                onClick={() => host.reveal("advanced", target)}
              >
                高级编辑
              </button>
            </div>
            <select
              aria-label="当前编辑场景"
              value={sceneId}
              onChange={(e) =>
                host.focus({ kind: "scene", id: e.target.value })
              }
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
            {renderer.TrialPanel && (
              <button
                disabled={!view.canPlay}
                onClick={() => {
                  if (finish())
                    try {
                      startTrial(
                        createRunSession(
                          editor,
                          session.read().current,
                          (baseline.current ?? run)?.seed,
                        ),
                      );
                    } catch (e) {
                      setError(message(e));
                    }
                }}
              >
                操作试算
              </button>
            )}
            {run && (
              <>
                {!run.current().result && (
                  <button onClick={() => launch("resume")}>继续原局</button>
                )}
                <button
                  disabled={!view.canPlay}
                  onClick={() => launch("replay")}
                >
                  <RotateCcw />
                  复测上局
                </button>
                {comparison && baseline.current && (
                  <button
                    onClick={() => {
                      if (!finish()) return;
                      run.dispose();
                      setRun(baseline.current);
                      baseline.current = undefined;
                      setComparison(undefined);
                    }}
                  >
                    恢复基准局
                  </button>
                )}
                {comparison && !comparison.blocked && (
                  <button
                    onClick={() => {
                      baseline.current?.dispose();
                      baseline.current = undefined;
                      setComparison(undefined);
                    }}
                  >
                    以本次为基准
                  </button>
                )}
              </>
            )}
            {view.diagnostics.length > 0 && (
              <button
                className={view.canPlay ? "" : "gs-danger"}
                onClick={() => begin("issues")}
              >
                检查 · {view.diagnostics.length}
              </button>
            )}
          </div>
          <Editing host={host} activate={activate} />
          {view.notice && (
            <small className="gs-status" role="status">
              {view.notice}
            </small>
          )}
        </main>
      )}
      {error && (
        <div role="alert" className="gs-toast">
          {error}
          <button aria-label="收起提示" onClick={() => setError("")}>
            <X />
          </button>
        </div>
      )}
      {saveIssue && (
        <Dialog
          title={saveIssue.uncertain ? "保存结果需要核实" : "保存未完成"}
          close={() => setSaveIssue(undefined)}
        >
          <p role="alert">{saveIssue.message}</p>
          <p>编辑内容还在。可以继续编辑或另存到新目录。</p>
          <footer>
            <button onClick={() => setSaveIssue(undefined)}>继续编辑</button>
            <button
              className="gs-primary"
              onClick={() => {
                setSaveIssue(undefined);
                show("save");
              }}
            >
              另存为新项目
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === "save" && (
        <CreateProjectDialog
          title={view.binding ? "另存为新项目" : "保存为项目"}
          repository={repository}
          initialName={title + (view.binding ? " 副本" : "")}
          close={closeDialog}
          submit={async (t) => save(t)}
        />
      )}
      {dialog === "close" && (
        <Dialog title="还有未保存的修改" close={closeDialog}>
          <p>
            保存后可从项目库重新打开。放弃修改也会清除此编辑会话的本地恢复副本。
          </p>
          <footer>
            <button className="gs-danger" onClick={() => void close(true)}>
              放弃修改
            </button>
            <button onClick={closeDialog}>继续编辑</button>
            <button
              className="gs-primary"
              onClick={() => {
                show(undefined);
                closeOnSave.current = true;
                void save();
              }}
            >
              保存并关闭
            </button>
          </footer>
        </Dialog>
      )}
      {dialog === "settings" && (
        <Dialog title="项目设置" close={closeDialog}>
          <fieldset>
            <label className="gs-field">
              <span>项目名称</span>
              <input
                ref={settingsName}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing)
                    commitSettings();
                }}
                name="name"
                defaultValue={title}
                required
                maxLength={60}
                readOnly={view.readOnly}
              />
            </label>
            <p>
              {view.binding?.workspace.path ??
                "当前是独立草稿，首次保存时选择项目目录。"}
            </p>
            <label className="gs-field">
              本地恢复副本
              <input
                type="checkbox"
                checked={protect}
                onChange={(e) => {
                  const v = e.target.checked;
                  setProtect(v);
                  session.protection(v);
                  void recovery
                    .setEnabled(v)
                    .catch((err) => setError(message(err)));
                }}
              />
            </label>
            <footer>
              <button
                type="button"
                disabled={!view.canSave}
                onClick={() => show("save")}
              >
                <Copy />
                另存为新项目
              </button>
              <button onClick={commitSettings} className="gs-primary">
                完成
              </button>
            </footer>
          </fieldset>
        </Dialog>
      )}
      {dialog === "issues" && (
        <Dialog title="项目检查" close={closeDialog}>
          {view.diagnostics.map((d, i) => (
            <button
              className="gs-ref"
              key={i}
              onClick={() => {
                closeDialog();
                if (d.source) session.focus(d.source, "advanced");
              }}
            >
              {d.message}
              <small>{d.path.join(" / ")}</small>
            </button>
          ))}
        </Dialog>
      )}
      {dialog === "scenes" && (
        <ScenesDialog
          session={session}
          editor={editor}
          view={view}
          creation={creation}
          close={closeDialog}
        />
      )}
      {dialog === "files" && (
        <ResourcesDialog
          session={session}
          editor={editor}
          view={view}
          close={closeDialog}
        />
      )}
      {dialog === "json" && (
        <DocumentDialog
          session={session}
          editor={editor}
          view={view}
          close={closeDialog}
        />
      )}
      {trial && renderer.TrialPanel && (
        <TrialDialog
          editor={editor}
          start={trial}
          baseline={baseline.current ?? run}
          close={() => startTrial(undefined)}
          Panel={renderer.TrialPanel}
        />
      )}
      <ReviewDialog session={session} view={view} report={report} />
    </>
  );
}
