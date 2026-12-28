import {
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import {
  ArrowLeft,
  RotateCcw,
  Undo2,
  Pause,
  Play,
  Text,
  Map as MapIcon,
  X,
  StepForward,
  History,
} from "lucide-react";
import type { AssetReader, PlayerProps } from "../../renderer/contracts";
import type { RunSession } from "./run-session";
import type { ReplayResult } from "./replay";
import type { EditTarget } from "../../editor/protocol";
import { LedgerPanel } from "./LedgerPanel";
import { createPlayHost } from "./play-host";

export type PlayPageProps = {
  session: RunSession;
  reader: AssetReader;
  Player: ComponentType<PlayerProps>;
  title: string;
  back: () => void;
  close: () => void;
  restart: () => void;
  comparison?: ReplayResult;
  previousVersion: boolean;
  locate: (t: EditTarget) => void;
};
export function PlayPage({
  session,
  reader,
  Player,
  title,
  back,
  close,
  restart,
  comparison,
  previousVersion,
  locate,
}: PlayPageProps) {
  const state = useSyncExternalStore(session.subscribe, session.read);
  const host = useMemo(
    () => createPlayHost(session, reader),
    [session, reader],
  );
  const [text, toggle] = useState(false),
    [ledger, showLedger] = useState(false);
  const clock = !!session.plan.game.clock;
  useEffect(() => {
    function pause() {
      if (!session.read().paused) session.pause();
    }
    function visibility() {
      if (document.hidden) pause();
    }
    window.addEventListener("blur", pause);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      window.removeEventListener("blur", pause);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [session]);
  useEffect(() => {
    if (state.paused || state.projection.result || (!clock && !state.auto))
      return;
    let id = 0;
    const loop = (time: number) => {
      session.frame(time);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [session, state.paused, state.projection.result, clock, state.auto]);
  const available = state.commands.filter((c) => !c.disabled && !c.manual);
  return (
    <main className="gs-workspace gs-playing">
      <header className="gs-bar">
        <button onClick={back}>
          <ArrowLeft size={16} />
          返回编辑
        </button>
        <div className="gs-title">
          <strong>{title}</strong>
          <small>
            {previousVersion ? "原局快照" : "试玩"} · {state.steps} 步
            {clock ? " · " + state.projection.tick + " 刻" : ""}
          </small>
        </div>
        <div className="gs-actions">
          <button
            aria-label={text ? "切换画面" : "文字视图"}
            title={text ? "切换画面" : "文字视图"}
            onClick={() => toggle(!text)}
          >
            {text ? <MapIcon /> : <Text />}
          </button>
          <button
            disabled={!state.canRewind}
            onClick={() => session.rewind()}
            aria-label="退一步"
          >
            <Undo2 />
            <span>退一步</span>
          </button>
          <button onClick={restart} aria-label="重新运行">
            <RotateCcw />
            <span>重新运行</span>
          </button>
          <button
            aria-label="操作记录"
            aria-pressed={ledger}
            onClick={() => showLedger(!ledger)}
          >
            <History />
          </button>
          <button className="gs-icon" onClick={close} aria-label="关闭项目">
            <X />
          </button>
        </div>
      </header>
      {(state.paused || clock || available.length === 1 || state.auto) &&
        !state.projection.result && (
          <div className="gs-subbar">
            {state.paused ? (
              <>
                <button
                  className="gs-primary"
                  onClick={() => session.pause(false)}
                >
                  <Play />
                  继续游戏
                </button>
                {clock && (
                  <>
                    <button
                      onClick={() => session.stepBackTick()}
                      disabled={!state.latest?.ticks}
                    >
                      退一刻
                    </button>
                    <button onClick={() => session.stepTick()}>
                      <StepForward />
                      推进一刻
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                {clock && (
                  <>
                    <button onClick={() => session.pause()}>
                      <Pause />
                      暂停
                    </button>
                    <select
                      aria-label="播放速度"
                      value={state.speed}
                      onChange={(e) => session.speed(Number(e.target.value))}
                    >
                      {[0.5, 1, 2, 4].map((x) => (
                        <option key={x} value={x}>
                          {x} 倍速
                        </option>
                      ))}
                    </select>
                  </>
                )}
                {state.auto ? (
                  <button onClick={() => session.automate()}>
                    <Pause />
                    停止自动操作
                  </button>
                ) : (
                  available.length === 1 && (
                    <button
                      onClick={() => session.automate(available[0].input)}
                    >
                      <Play />
                      自动执行「{available[0].label}」
                    </button>
                  )
                )}
              </>
            )}
          </div>
        )}
      {comparison && (
        <div className="gs-message" role="status">
          {comparison.blocked
            ? "复测在第 " +
              comparison.blocked.step +
              " 步停止 · " +
              comparison.blocked.reason
            : "已复测 " + state.steps + " 步，原局记录已保留。"}
          <button onClick={() => showLedger(true)}>查看对照</button>
        </div>
      )}
      {state.fault && (
        <p role="alert" className="gs-message">
          {state.fault}
        </p>
      )}
      <Player host={host} textOnly={text} />
      {ledger && (
        <LedgerPanel
          session={session}
          comparison={comparison}
          close={() => showLedger(false)}
          locate={locate}
        />
      )}
    </main>
  );
}
