import {
  useState,
  useMemo,
  useCallback,
  useRef,
  useSyncExternalStore,
  useEffect,
  useLayoutEffect,
  type ComponentType,
} from "react";
import { Copy, X } from "lucide-react";
import { byId, type Editor, type EditTarget } from "../../editor";
import type { Renderer, ActiveEditor } from "../../renderer";
import { assetReader } from "../projects/assets";
import type { Creation } from "../projects/creation";
import type { Repository } from "../projects/repository";
import {
  CreateProjectDialog,
  type SaveTarget,
} from "../projects/CreateProjectDialog";
import { Dialog } from "../ui/Dialog";
import { hasCode, message } from "../host/files";
import {
  createRunSession,
  samePlaySource,
  type RunSession,
} from "../play/run-session";
import { retest, disposeTest, type TestRun } from "../play/retest";
import { RestartDialog } from "../play/RestartDialog";
import { WorkbenchToolbar } from "./WorkbenchToolbar";
import { CoverDialog } from "../projects/CoverDialog";
import { ProjectSwitch, type ProjectChange } from "./ProjectSwitch";
import { LiveStage } from "./LiveStage";
import "./workbench.css";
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
  initialTest?: TestRun;
  initialLive?: boolean;
  others: EditSession[];
  switchProject: (
    next: ProjectChange,
    state: { test?: TestRun; live: boolean },
  ) => void;
  initialFull?: boolean;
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
  initialTest,
  initialLive = false,
  others,
  switchProject,
  initialFull = false,
  recovered,
  leave,
}: Props) {
  const view = useSyncExternalStore(session.subscribe, session.read);
  const { current, mode } = view;
  const { game } = current;
  const [error, setError] = useState(""),
    [dialog, show] = useState<
      | "save"
      | "close"
      | "scenes"
      | "settings"
      | "issues"
      | "files"
      | "json"
      | "cover"
      | "switch"
      | "restart"
    >();
  const [test, setTest] = useState<TestRun | undefined>(initialTest);
  const [live, setLive] = useState(initialLive);
  const [playing, setPlaying] = useState(!!initialTest && initialFull);
  const [trial, startTrial] = useState<RunSession>();
  const run = test?.session,
    comparison = test?.comparison;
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
    disposeTest(test);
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
        disposeTest(test);
        setTest(undefined);
        setLive(false);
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
  function fresh(source = session.read().current) {
    const next = createRunSession(editor, source);
    disposeTest(test);
    setTest({ session: next });
  }
  function launch(action: "play" | "resume" | "replay" | "restart") {
    if (!finish()) return;
    if (
      action === "play" &&
      dialog !== "restart" &&
      (run?.read().canRewind || test?.original?.read().canRewind)
    ) {
      show("restart");
      return;
    }
    try {
      if (action === "resume" && run) run.pause(false);
      else if (action === "replay" && test)
        setTest(retest(editor, session.read().current, test));
      else
        fresh(
          action === "restart" && run ? run.source : session.read().current,
        );
      show(undefined);
      setPlaying(true);
    } catch (e) {
      setError(message(e));
    }
  }
  function toggleLive() {
    if (!finish()) return;
    try {
      if (live) run?.pause();
      else if (!run) fresh();
      else if (!comparison?.blocked || test?.checkpoint !== run.current())
        run.pause(false);
      setLive(!live);
    } catch (e) {
      setError(message(e));
    }
  }
  const outdated = useMemo(
    () => !!run && !samePlaySource(run.source, current),
    [run, current],
  );
  useLayoutEffect(() => {
    if (!live || playing || !test) return;
    if (!view.canPlay) {
      test.session.pause();
      return;
    }
    if (!outdated) return;
    try {
      setTest(retest(editor, current, test));
    } catch (e) {
      test.session.pause();
      setError(message(e));
    }
  }, [current, outdated, test, view.canPlay, live, playing, editor]);
  function locate(target: EditTarget) {
    if (!finish()) return;
    const owner = target.prototypeId
      ? byId(game.prototypes, target.prototypeId)
      : target.sceneId
        ? byId(game.scenes, target.sceneId)
        : game;
    if (!byId(owner?.rules ?? [], target.id)) {
      setError("当前版本已经移除此规则。");
      return;
    }
    if (!live) run?.pause();
    setPlaying(false);
    session.focus(target, "advanced");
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
  function simulate() {
    if (!finish()) return;
    try {
      startTrial(
        createRunSession(
          editor,
          session.read().current,
          (test?.original ?? run)?.seed,
        ),
      );
    } catch (e) {
      setError(message(e));
    }
  }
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
          locate={locate}
          previousVersion={outdated}
          back={() => {
            if (!live) run.pause();
            setPlaying(false);
          }}
          restart={() => launch("restart")}
          close={() => void close()}
        />
      ) : (
        <main className="gs-workspace">
          <WorkbenchToolbar
            view={view}
            host={host}
            live={live}
            test={test}
            begin={begin}
            openLibrary={() => {
              if (finish()) active.current?.openRuleLibrary?.();
            }}
            undo={() => {
              if (finish()) session.undo();
            }}
            redo={() => {
              if (finish()) session.redo();
            }}
            save={() => void save()}
            close={() => void close()}
            simulate={renderer.TrialPanel ? simulate : undefined}
            toggleLive={toggleLive}
            launch={launch}
            restore={() => {
              if (!finish() || !test?.original) return;
              test.session.dispose();
              setTest({ session: test.original });
              setLive(false);
            }}
            adopt={() => {
              if (!finish() || !test) return;
              test.original?.dispose();
              setTest({ session: test.session });
            }}
          />
          <Editing
            host={host}
            trial={renderer.TrialPanel && view.canPlay ? simulate : undefined}
            activate={activate}
            stage={
              live && test ? (
                !view.canPlay || outdated ? (
                  <div className="gs-test-hold" role="status">
                    <strong>试玩已暂停</strong>
                    <p>
                      {view.canPlay
                        ? "等待复测当前版本。"
                        : "修正项目中的问题后会自动复测。"}
                    </p>
                    <button onClick={() => begin("issues")}>
                      查看项目检查
                    </button>
                  </div>
                ) : (
                  <LiveStage
                    test={test}
                    reader={reader}
                    Player={renderer.Player}
                    focus={host.focus}
                    locate={locate}
                    restart={() => {
                      if (!finish()) return;
                      try {
                        fresh();
                      } catch (e) {
                        setError(message(e));
                      }
                    }}
                    expand={() => {
                      if (finish()) setPlaying(true);
                    }}
                  />
                )
              ) : undefined
            }
          />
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
      {dialog === "restart" && (
        <RestartDialog
          cancel={closeDialog}
          restart={() => launch("play")}
          currentProject
        />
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
      {dialog === "switch" && (
        <ProjectSwitch
          current={view}
          others={others}
          repository={repository}
          close={closeDialog}
          action={show}
          switchTo={(next) => switchProject(next, { test, live })}
        />
      )}
      {dialog === "cover" && (
        <CoverDialog
          content={current}
          close={closeDialog}
          apply={(value) => {
            const r = report(session.setCover(view.stamp, value));
            if (r.status !== "accepted" && r.status !== "unchanged")
              throw Error("无法更新封面，请重新选择。");
          }}
        />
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
          {!view.diagnostics.length && <p>项目检查通过，可以保存和试玩。</p>}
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
          baseline={test?.original ?? run}
          close={() => startTrial(undefined)}
          Panel={renderer.TrialPanel}
        />
      )}
      <ReviewDialog session={session} view={view} report={report} />
    </>
  );
}
