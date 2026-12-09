import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Dice5,
  FolderOpen,
  Layers3,
  RotateCcw,
  Spade,
  TrendingUp,
} from "lucide-react";
import {
  Component,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  boardDesign,
  storyDesign,
  DESIGN_FILE_MAX_BYTES,
  parseDesignDocument,
  type DesignDocument,
} from "../../game-design/document";
import {
  playablePresets,
  type PlayablePreset,
  type TemplateId,
} from "../../game-design/registry";
import { TemporaryStory } from "../../game-editor/scenes/branching-story/TemporaryStory";
import { TemporaryBoard } from "../../game-editor/TemporaryBoard";
import {
  CardScoringGame,
  DoudizhuGame,
  ResourceGame,
} from "../../game-editor/scenes/TemporaryGames";
import "./styles.css";

const icons = {
  "board-economy": Dice5,
  doudizhu: Spade,
  "card-scoring": Layers3,
  "resource-development": TrendingUp,
  "branching-story": BookOpen,
};

export type PlaygroundGameId = TemplateId;

function message(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

class GameErrorBoundary extends Component<
  { children: ReactNode },
  { error: string | null }
> {
  state = { error: null };
  static getDerivedStateFromError(error: unknown) {
    return { error: message(error) };
  }
  render() {
    return this.state.error ? (
      <p className="form-error" role="alert">
        {this.state.error}
      </p>
    ) : (
      this.props.children
    );
  }
}

function GameSession({
  game,
  document,
  exit,
  standalone,
  copyPreset,
}: {
  game?: PlayablePreset;
  document?: DesignDocument;
  exit(): void;
  standalone: boolean;
  copyPreset?(id: TemplateId): void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState("");
  const restart = () => {
    setError("");
    setAttempt((value) => value + 1);
  };
  const perform = useCallback((action: () => void) => {
    try {
      action();
      setError("");
    } catch (error) {
      setError(message(error));
    }
  }, []);
  const controls = { seed: (42 + attempt) >>> 0, restart, exit, perform };
  let scene: ReactNode;
  if (document) {
    scene =
      document.gameplayId === "board-economy" ? (
        <TemporaryBoard document={document} {...controls} />
      ) : (
        <TemporaryStory document={document} perform={perform} />
      );
  } else if (game) {
    switch (game.gameplayId) {
      case "board-economy":
        scene = (
          <TemporaryBoard document={boardDesign(game.create())} {...controls} />
        );
        break;
      case "doudizhu":
        scene = <DoudizhuGame create={game.create} {...controls} />;
        break;
      case "card-scoring":
        scene = <CardScoringGame create={game.create} {...controls} />;
        break;
      case "resource-development":
        scene = <ResourceGame create={game.create} {...controls} />;
        break;
      case "branching-story":
        scene = (
          <TemporaryStory
            document={storyDesign(game.create())}
            perform={perform}
          />
        );
        break;
    }
  }
  return (
    <>
      <header className="playground-session-header">
        {standalone && !document ? (
          <a className="button" href="#">
            <ArrowLeft size={18} aria-hidden="true" /> 全部玩法
          </a>
        ) : (
          <button type="button" className="button" onClick={exit}>
            <ArrowLeft size={18} aria-hidden="true" /> 返回玩法列表
          </button>
        )}
        <div className="playground-session-actions">
          <button className="button" onClick={restart}>
            <RotateCcw size={16} aria-hidden="true" /> 重新开始
          </button>
          {game && copyPreset && (
            <button
              className="button primary"
              onClick={() => copyPreset(game.id)}
            >
              用此预设创建项目
            </button>
          )}
        </div>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="playground-scene">
        <GameErrorBoundary key={attempt}>{scene}</GameErrorBoundary>
      </div>
    </>
  );
}

export function Playground({
  gameId,
  select,
  standalone = false,
  copyPreset,
}: {
  gameId: string;
  select(id: PlaygroundGameId | ""): void;
  standalone?: boolean;
  copyPreset?(id: TemplateId): void;
}) {
  const root = useRef<HTMLElement>(null);
  const game = playablePresets.find((item) => item.id === gameId);
  const [document, setDocument] = useState<DesignDocument>();
  const [fileError, setFileError] = useState("");
  const playing = !!game || !!document;

  async function openFile(file: File) {
    try {
      if (file.size > DESIGN_FILE_MAX_BYTES)
        throw new Error("方案文件超过 4 MiB。");
      setDocument(parseDesignDocument(JSON.parse(await file.text())));
      setFileError("");
    } catch (error) {
      setFileError(`无法试玩这份方案：${message(error)}`);
    }
  }

  useEffect(() => {
    if (standalone) {
      window.document.title = playing
        ? `${document?.model.name ?? game?.name} · 玩法试玩`
        : "玩法试玩";
      window.scrollTo(0, 0);
    } else {
      root.current?.parentElement?.scrollTo({ top: 0 });
    }
    root.current?.focus({ preventScroll: true });
  }, [game, document, playing, standalone]);

  return (
    <section
      className={playing ? "playground-playing" : "playground-home"}
      aria-label={playing ? "临时对局" : "玩法试玩"}
      tabIndex={-1}
      ref={root}
    >
      {playing ? (
        <GameSession
          key={document?.model.id ?? game?.id}
          game={game}
          document={document}
          exit={() => {
            setDocument(undefined);
            select("");
          }}
          standalone={standalone}
          copyPreset={copyPreset}
        />
      ) : (
        <>
          <header className="playground-heading">
            <h1>玩法试玩</h1>
            <p>选一个玩法直接开局。离开对局后，进度会清空。</p>
          </header>
          {standalone && (
            <label className="playground-import">
              <FolderOpen size={16} aria-hidden="true" />
              打开方案文件
              <input
                type="file"
                accept=".json,application/json"
                aria-label="打开方案文件"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void openFile(file);
                }}
              />
            </label>
          )}
          {fileError && (
            <p className="form-error" role="alert">
              {fileError}
            </p>
          )}
          <ul className="playground-games">
            {playablePresets.map(({ id, gameplayId, name, description }) => {
              const Icon = icons[gameplayId];
              const content = (
                <>
                  <span className="playground-icon">
                    <Icon size={28} aria-hidden="true" />
                  </span>
                  <strong>
                    {gameplayId === "board-economy"
                      ? `棋盘经济 · ${name}`
                      : gameplayId === "branching-story"
                        ? `分支剧情 · ${name}`
                        : name}
                  </strong>
                  <span className="playground-description">{description}</span>
                  <span className="playground-cta">
                    试玩 <ArrowRight size={18} aria-hidden="true" />
                  </span>
                </>
              );
              return (
                <li key={id}>
                  {standalone ? (
                    <a
                      className="playground-game"
                      data-game={gameplayId}
                      href={`#${id}`}
                    >
                      {content}
                    </a>
                  ) : (
                    <button
                      className="playground-game"
                      data-game={gameplayId}
                      type="button"
                      onClick={() => select(id)}
                    >
                      {content}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
