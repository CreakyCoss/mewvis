import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import {
  ChevronUp,
  ChevronDown,
  Flag,
  History,
  LocateFixed,
  Maximize2,
  PauseCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  StepBack,
  TriangleAlert,
} from "lucide-react";
import type { EditTarget, EntityId } from "../../editor/protocol";
import type { AssetReader, PlayerProps } from "../../renderer/contracts";
import { RestartDialog } from "../play/RestartDialog";
import { AutoAction, Playback } from "../play/Playback";
import { createPlayHost } from "../play/play-host";
import { LedgerPanel } from "../play/LedgerPanel";
import { ruleAt, testFeedback, type TestRun } from "../play/retest";

type Props = {
  test: TestRun;
  reader: AssetReader;
  Player: ComponentType<PlayerProps>;
  restart: () => void;
  expand: () => void;
  locate: (target: EditTarget) => void;
  focus: (target: EditTarget) => void;
};
export function LiveStage({
  test,
  reader,
  Player,
  restart,
  expand,
  locate,
  focus,
}: Props) {
  const { session, comparison } = test;
  const [history, open] = useState(false);
  const [folded, fold] = useState(false);
  const [prompt, ask] = useState(false);
  const [selected, select] = useState<EntityId>();
  const view = useSyncExternalStore(session.subscribe, session.read);
  const container = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!folded) return;
    const compact = window.matchMedia("(max-width: 800px)");
    const showDesktop = () => {
      if (!compact.matches) fold(false);
    };
    showDesktop();
    compact.addEventListener("change", showDesktop);
    return () => compact.removeEventListener("change", showDesktop);
  }, [folded]);
  useEffect(() => {
    if (
      !container.current ||
      view.paused ||
      (!session.plan.game.clock && !view.auto)
    )
      return;
    // The compact advanced editor can hide the entire canvas behind another
    // panel. A hidden clock must not advance while the author edits a field.
    const observer = new ResizeObserver(([entry]) => {
      if (!entry.contentRect.width || !entry.contentRect.height)
        session.pause();
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [session, view.auto, view.paused]);
  const host = useMemo(
    () => createPlayHost(session, reader),
    [session, reader],
  );
  const feedback = testFeedback(test);
  const blocked = !!feedback && !!comparison?.blocked;
  const ended = view.projection.result;
  const target = ruleAt(test);
  const entity = view.projection.entities.find((e) => e.id === selected);
  const source: EditTarget | undefined =
    entity && typeof entity.id === "string"
      ? { kind: "node", id: entity.id, sceneId: view.projection.sceneId }
      : entity?.prototypeId
        ? { kind: "prototype", id: entity.prototypeId }
        : undefined;
  return (
    <section
      ref={container}
      className="gs-live"
      aria-label="实时试玩"
      data-folded={folded}
    >
      <header className="gs-live-bar">
        <strong className={blocked ? "gs-danger" : ""}>
          {ended ? (
            <>
              <Flag />
              已结束
            </>
          ) : view.paused ? (
            <>
              <PauseCircle />
              已暂停
            </>
          ) : (
            <>
              <Radio />
              实时试玩
            </>
          )}
        </strong>
        <button
          aria-label="查看试跑记录"
          aria-expanded={history}
          onClick={() => open(!history)}
        >
          <History />
          <span>记录</span>
          {view.steps}
          <ChevronDown />
        </button>
        <div className="gs-actions">
          {!folded && <AutoAction session={session} />}
          <button
            title="试玩上一步"
            aria-label="试玩上一步"
            onClick={() => session.rewind()}
            disabled={!view.canRewind}
          >
            <StepBack />
            <span>上一步</span>
          </button>
          <button
            title="重新开始试玩"
            aria-label="重新开始试玩"
            onClick={() =>
              view.canRewind || comparison ? ask(true) : restart()
            }
          >
            <RotateCcw />
            <span>重开</span>
          </button>
          <button title="展开试玩" aria-label="展开试玩" onClick={expand}>
            <Maximize2 />
            <span>展开</span>
          </button>
          <button
            className="gs-fold"
            aria-expanded={!folded}
            aria-label={folded ? "显示试玩画面" : "收起试玩画面"}
            onClick={() => {
              if (!folded && view.auto) session.automate();
              if (!folded && session.plan.game.clock) session.pause();
              fold(!folded);
            }}
          >
            {folded ? <ChevronDown /> : <ChevronUp />}
          </button>
        </div>
      </header>
      <div className="gs-live-game" hidden={folded}>
        {!folded && <Playback session={session} />}
        <Player
          key={session.initial.run.runId}
          host={host}
          inline
          onFocusEntity={select}
        />
      </div>
      <footer
        className="gs-live-bottom"
        data-status={
          view.fault || blocked ? "warning" : feedback ? "changed" : "neutral"
        }
      >
        <span role="status">
          {view.fault || blocked ? (
            <TriangleAlert />
          ) : feedback ? (
            <RefreshCw />
          ) : null}
          {view.fault ??
            feedback ??
            view.latest?.label ??
            "修改玩法设置后，将按本局操作自动复测。"}
        </span>
        <div className="gs-live-links">
          {!blocked && source && entity && (
            <button
              onClick={() => focus(source)}
              title={"编辑「" + entity.name + "」"}
            >
              <LocateFixed />
              <span>编辑「{entity.name}」</span>
            </button>
          )}
          {target && (
            <button onClick={() => locate(target)}>
              {(blocked || !source) && <LocateFixed />}
              {blocked ? "定位原因" : "查看规则"}
            </button>
          )}
        </div>
      </footer>
      {prompt && (
        <RestartDialog
          cancel={() => ask(false)}
          restart={() => {
            ask(false);
            open(false);
            restart();
          }}
        />
      )}
      {history && (
        <LedgerPanel
          session={session}
          comparison={comparison}
          locate={(t) => {
            open(false);
            locate(t);
          }}
          close={() => open(false)}
        />
      )}
    </section>
  );
}
