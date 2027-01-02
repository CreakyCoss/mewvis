import { useEffect, useSyncExternalStore } from "react";
import { FastForward, Pause, Play, StepForward } from "lucide-react";
import type { RunSession } from "./run-session";

// Only the visible player drives time. Fullscreen and embedded playback use
// the same session and controls, including slow motion and tick stepping.
export function Playback({ session }: { session: RunSession }) {
  const state = useSyncExternalStore(session.subscribe, session.read);
  const clock = !!session.plan.game.clock;
  useEffect(() => {
    function pause() {
      if ((clock || session.read().auto) && !session.read().paused)
        session.pause();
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
  }, [session, clock]);
  useEffect(() => {
    if (state.paused || state.projection.result || (!clock && !state.auto))
      return;
    session.resetFrame();
    let id = 0;
    const loop = (time: number) => {
      if (document.hidden || document.querySelector("dialog[open]")) {
        session.pause();
        return;
      }
      session.frame(time);
      id = requestAnimationFrame(loop);
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [session, state.paused, state.projection.result, clock, state.auto]);

  return (
    <>
      {(state.paused || clock) && !state.projection.result && (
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
            </>
          )}
        </div>
      )}
    </>
  );
}
export function AutoAction({ session }: { session: RunSession }) {
  const state = useSyncExternalStore(session.subscribe, session.read);
  const enabled = state.commands.filter((c) => !c.disabled);
  if (state.paused || state.projection.result) return null;
  if (state.auto)
    return (
      <button
        className="gs-automation"
        aria-label="停止自动操作"
        onClick={() => session.automate()}
      >
        <Pause />
        <span>停止自动操作</span>
      </button>
    );
  const only = enabled.length === 1 ? enabled[0] : undefined;
  if (!only || only.manual) return null;
  const label = "自动执行「" + only.label + "」";
  return (
    <button
      className="gs-automation"
      aria-label={label}
      title={label}
      onClick={() => session.automate(only.input)}
    >
      <FastForward />
      <span>自动执行</span>
    </button>
  );
}
