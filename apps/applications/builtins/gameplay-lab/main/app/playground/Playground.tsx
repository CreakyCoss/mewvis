import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Dice5,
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
  BoardGame,
  CardScoringGame,
  DoudizhuGame,
  ResourceGame,
  StoryGame,
} from "./Games";
import "./styles.css";

const games = [
  {
    id: "board-economy",
    name: "棋盘经济",
    description: "掷骰前进，买下港湾的地产，靠租金周转。",
    Icon: Dice5,
    Play: BoardGame,
  },
  {
    id: "doudizhu",
    name: "斗地主",
    description: "和两位电脑对手叫分、出牌，先打完手牌。",
    Icon: Spade,
    Play: DoudizhuGame,
  },
  {
    id: "card-scoring",
    name: "组合计分",
    description: "从手牌里凑组合，利用配对和倍率达到目标分。",
    Icon: Layers3,
    Play: CardScoringGame,
  },
  {
    id: "resource-development",
    name: "回合资源发展",
    description: "在提升产能和推进研究之间做取舍。",
    Icon: TrendingUp,
    Play: ResourceGame,
  },
  {
    id: "branching-story",
    name: "分支剧情",
    description: "在雾港做出选择，看看一封信会去往哪里。",
    Icon: BookOpen,
    Play: StoryGame,
  },
] as const;
type Game = (typeof games)[number];
export type PlaygroundGameId = Game["id"];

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
  exit,
  standalone,
}: {
  game: Game;
  exit(): void;
  standalone: boolean;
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
  return (
    <>
      <header className="playground-session-header">
        {standalone ? (
          <a className="button" href="#">
            <ArrowLeft size={18} aria-hidden="true" /> 全部玩法
          </a>
        ) : (
          <button type="button" className="button" onClick={exit}>
            <ArrowLeft size={18} aria-hidden="true" /> 返回玩法列表
          </button>
        )}
        <button className="button" onClick={restart}>
          <RotateCcw size={16} aria-hidden="true" /> 重新开始
        </button>
      </header>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="playground-scene">
        <GameErrorBoundary key={attempt}>
          <game.Play
            seed={(42 + attempt) >>> 0}
            restart={restart}
            exit={exit}
            perform={perform}
          />
        </GameErrorBoundary>
      </div>
    </>
  );
}

export function Playground({
  gameId,
  select,
  standalone = false,
}: {
  gameId: string;
  select(id: PlaygroundGameId | ""): void;
  standalone?: boolean;
}) {
  const root = useRef<HTMLElement>(null);
  const game = games.find((item) => item.id === gameId);
  useEffect(() => {
    if (standalone) {
      document.title = game ? `${game.name} · 玩法试玩` : "玩法试玩";
      window.scrollTo(0, 0);
    } else {
      root.current?.parentElement?.scrollTo({ top: 0 });
    }
    root.current?.focus({ preventScroll: true });
  }, [game, standalone]);

  return (
    <section
      className={game ? "playground-playing" : "playground-home"}
      aria-label={game ? "临时对局" : "玩法试玩"}
      tabIndex={-1}
      ref={root}
    >
      {game ? (
        <GameSession
          key={game.id}
          game={game}
          exit={() => select("")}
          standalone={standalone}
        />
      ) : (
        <>
          <header className="playground-heading">
            <h1>玩法试玩</h1>
            <p>选一个玩法直接开局。离开对局后，进度会清空。</p>
          </header>
          <ul className="playground-games">
            {games.map(({ id, name, description, Icon }) => {
              const content = (
                <>
                  <span className="playground-icon">
                    <Icon size={28} aria-hidden="true" />
                  </span>
                  <strong>{name}</strong>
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
                      data-game={id}
                      href={`#${id}`}
                    >
                      {content}
                    </a>
                  ) : (
                    <button
                      className="playground-game"
                      data-game={id}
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
