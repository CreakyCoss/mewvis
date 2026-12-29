import {
  useMemo,
  useState,
  useSyncExternalStore,
  type ComponentType,
} from "react";
import {
  ArrowLeft,
  RotateCcw,
  Undo2,
  PencilLine,
  Text,
  Map as MapIcon,
  X,
  History,
  CircleHelp,
} from "lucide-react";
import type { AssetReader, PlayerProps } from "../../renderer/contracts";
import type { RunSession } from "./run-session";
import { stopMessage, type ReplayResult } from "./replay";
import type { EditTarget } from "../../editor/protocol";
import { Dialog } from "../ui/Dialog";
import { RestartDialog } from "./RestartDialog";
import { AutoAction, Playback } from "./Playback";
import { LedgerPanel } from "./LedgerPanel";
import { createPlayHost } from "./play-host";

export type PlayPageProps = {
  session: RunSession;
  reader: AssetReader;
  Player: ComponentType<PlayerProps>;
  title: string;
  back: () => void;
  close?: () => void;
  template?: { label: string; steps?: string[]; adapt: () => void };
  restart: () => void;
  comparison?: ReplayResult;
  previousVersion: boolean;
  locate?: (t: EditTarget) => void;
};
export function PlayPage({
  session,
  reader,
  Player,
  title,
  back,
  close,
  template,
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
  const [prompt, ask] = useState<"help" | "restart">();
  const clock = !!session.plan.game.clock;
  return (
    <main className="gs-workspace gs-playing">
      <header className="gs-bar gs-player-header">
        <button
          aria-label={template ? "返回探索" : "返回工作台"}
          onClick={back}
        >
          <ArrowLeft size={16} />
          <span>{template ? "返回" : "返回工作台"}</span>
        </button>
        <div className="gs-title">
          <strong>{title}</strong>
          <small>
            {template?.label ?? (previousVersion ? "原局快照" : "试玩")} ·{" "}
            {state.steps} 步{clock ? " · " + state.projection.tick + " 刻" : ""}
          </small>
        </div>
        <div className="gs-actions">
          <AutoAction session={session} />
          {!!template?.steps?.length && (
            <button
              aria-label="玩法说明"
              title="玩法说明"
              onClick={() => ask("help")}
            >
              <CircleHelp />
            </button>
          )}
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
          <button
            onClick={() =>
              state.canRewind || comparison ? ask("restart") : restart()
            }
            aria-label="重新运行"
          >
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
          {template && (
            <button
              className="gs-primary"
              aria-label="改成我的游戏"
              onClick={template.adapt}
            >
              <PencilLine />
              改成我的游戏
            </button>
          )}
          {close && (
            <button className="gs-icon" onClick={close} aria-label="关闭项目">
              <X />
            </button>
          )}
        </div>
      </header>
      <Playback session={session} />
      {comparison && state.latest === comparison.comparison.at(-1)?.entry && (
        <div className="gs-message" role="status">
          {comparison.blocked
            ? "复测在" + stopMessage(comparison.blocked)
            : "已复测 " + state.steps + " 步，原局记录已保留。"}
          <button onClick={() => showLedger(true)}>查看对照</button>
        </div>
      )}
      {state.fault && (
        <p role="alert" className="gs-message">
          {state.fault}
        </p>
      )}
      <Player key={session.initial.run.runId} host={host} textOnly={text} />
      {prompt === "restart" && (
        <RestartDialog
          cancel={() => ask(undefined)}
          restart={() => {
            ask(undefined);
            showLedger(false);
            restart();
          }}
        />
      )}
      {prompt === "help" && (
        <Dialog title="玩法说明" close={() => ask(undefined)}>
          <h3>
            {title} · {template?.label}
          </h3>
          <ol className="gs-guide">
            {template?.steps?.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
          <footer>
            <button className="gs-primary" onClick={() => ask(undefined)}>
              返回本局
            </button>
          </footer>
        </Dialog>
      )}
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
